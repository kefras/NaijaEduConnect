# Booking Platform — Data Model and ERD

Phase: Design and Architecture

Status: Selected design draft; implementation and database
testing are pending.

## Objective

Model users, roles, tutor availability, bookings, shared
resources, reminders, browser sessions, and provider-revocation jobs.

## Design Assumptions

- Each user has one role: learner, tutor, or admin.
- Each session slot belongs to one tutor.
- Each booking reserves one slot for one learner.
- Cancelled bookings remain as history.
- Eligible cancelled slots can be booked again.
- Resources belong to a specific booking.
- Cognito establishes identity; application database roles
  and account status govern authorization.
- Shared browser sessions are stored in PostgreSQL initially.
- The initial version does not silently refresh provider tokens.
- Provider-revocation jobs survive application and worker restarts.

## Entities

| Entity | Table | Purpose |
|---|---|---|
| Role | roles | Supported application roles |
| User | users | Account and verified identity mapping |
| TutorProfile | tutor_profiles | Tutor-specific information |
| Slot | slots | Offered session times |
| Booking | bookings | Reservations and their history |
| Resource | resources | Shared-file metadata |
| Notification | notifications | Reminder scheduling and delivery |
| Session | sessions | Server-side browser sessions |
| ProviderRevocationJob | provider_revocation_jobs | Durable provider-token revocation |

## Diagram Key

- PK: Primary key.
- FK: Foreign key.
- UK: Unique key.
- ||: Exactly one.
- o|: Zero or one.
- o{: Zero or many.
- Fields are required unless marked nullable.
- UUID identifies records.
- TIMESTAMPTZ represents an instant, displayed using the
  user's selected time zone.

## Entity-Relationship Diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : classifies
    USERS ||--o| TUTOR_PROFILES : has
    TUTOR_PROFILES ||--o{ SLOTS : offers
    USERS ||--o{ BOOKINGS : makes
    SLOTS ||--o{ BOOKINGS : has_history
    BOOKINGS ||--o{ RESOURCES : contains
    USERS ||--o{ RESOURCES : uploads
    BOOKINGS ||--o{ NOTIFICATIONS : generates
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ SESSIONS : has
    SESSIONS ||--o| PROVIDER_REVOCATION_JOBS : has

    ROLES {
        uuid id PK
        varchar name UK
    }

    USERS {
        uuid id PK
        uuid role_id FK
        varchar email UK
        varchar full_name
        varchar auth_issuer
        varchar auth_subject
        varchar account_status
        varchar timezone
        timestamptz created_at
        timestamptz updated_at
    }

    TUTOR_PROFILES {
        uuid id PK
        uuid user_id FK, UK
        varchar headline
        text bio
        varchar subject
        timestamptz created_at
        timestamptz updated_at
    }

    SLOTS {
        uuid id PK
        uuid tutor_profile_id FK
        timestamptz starts_at
        timestamptz ends_at
        boolean is_published
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKINGS {
        uuid id PK
        uuid slot_id FK
        uuid learner_id FK
        varchar status
        timestamptz cancelled_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    RESOURCES {
        uuid id PK
        uuid booking_id FK
        uuid uploaded_by FK
        varchar title
        varchar storage_key UK
        varchar original_filename
        varchar content_type
        bigint size_bytes
        varchar upload_status
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid booking_id FK
        uuid recipient_id FK
        varchar type
        varchar channel
        varchar status
        timestamptz scheduled_at
        timestamptz next_attempt_at
        timestamptz sent_at "nullable"
        integer attempts
        uuid claim_token "nullable"
        timestamptz lease_expires_at "nullable"
        varchar provider_message_id "nullable"
        text last_error "nullable"
        timestamptz created_at
    }

    SESSIONS {
        uuid id PK
        uuid user_id FK
        varchar session_token_hash UK
        text encrypted_provider_tokens "nullable after cleanup"
        varchar csrf_token_hash
        timestamptz created_at
        timestamptz last_seen_at
        timestamptz idle_expires_at
        timestamptz absolute_expires_at
        timestamptz revoked_at "nullable"
    }

    PROVIDER_REVOCATION_JOBS {
        uuid id PK
        uuid session_id FK, UK
        text encrypted_refresh_token "nullable after cleanup"
        varchar status
        integer attempts
        timestamptz next_attempt_at
        uuid claim_token "nullable"
        timestamptz lease_expires_at "nullable"
        timestamptz deadline_at
        varchar last_error_code "nullable"
        timestamptz created_at
    }
```

## Foreign-Key Mapping

| Foreign key | Referenced key |
|---|---|
| users.role_id | roles.id |
| tutor_profiles.user_id | users.id |
| slots.tutor_profile_id | tutor_profiles.id |
| bookings.slot_id | slots.id |
| bookings.learner_id | users.id |
| resources.booking_id | bookings.id |
| resources.uploaded_by | users.id |
| notifications.booking_id | bookings.id |
| notifications.recipient_id | users.id |
| sessions.user_id | users.id |
| provider_revocation_jobs.session_id | sessions.id |

## Relationships

- One role classifies many users.
- A user has zero or one tutor profile.
- A tutor profile offers zero or many slots.
- A learner can have many bookings.
- A slot can have several historical bookings, but at most
  one confirmed or completed booking.
- Each resource belongs to one booking and records its uploader.
- Each notification belongs to one booking and one recipient.
- A user can have multiple browser sessions.
- A browser session has zero or one provider-revocation job.
- Each provider-revocation job belongs to exactly one session.

The tutor for a booking is determined through:
Booking → Slot → TutorProfile → User.

A new learner booking a previously cancelled slot must not
gain access to resources belonging to an earlier booking.

## Allowed Status Values

| Field | Allowed values |
|---|---|
| roles.name | learner, tutor, admin |
| users.account_status | active, disabled |
| bookings.status | confirmed, cancelled, completed |
| resources.upload_status | pending, ready, failed |
| notifications.status | pending, processing, sent, failed, cancelled |
| notifications.channel | email initially |
| notifications.type | session_reminder initially |
| provider_revocation_jobs.status | pending, processing, succeeded, failed |

Enforce allowed values using database constraints.

## Preventing Double-Booking

Use a PostgreSQL partial unique index:

```sql
CREATE UNIQUE INDEX uq_bookings_reserved_slot
ON bookings (slot_id)
WHERE status IN ('confirmed', 'completed');
```

Both slot_id and status must be NOT NULL.

This prevents multiple confirmed/completed reservations for
one slot while retaining cancelled booking history.

The backend maps this specific reservation conflict to
409 Conflict.

| Scenario | Expected result |
|---|---|
| First reservation | Allowed if the slot is eligible |
| Second reservation for the same slot | Rejected |
| Rebooking after cancellation | Allowed if the future slot remains eligible |
| Concurrent reservation attempts | At most one succeeds |

Booking retry behaviour uses reconciliation through the
learner's bookings. Idempotency-key replay is deferred.

See [Booking Retries](../architecture/booking-retries.md).

## Identity Mapping

Use the verified issuer and subject together to identify
an application account.

```sql
ALTER TABLE users
ADD CONSTRAINT uq_users_identity
UNIQUE (auth_issuer, auth_subject);
```

Both fields are required for provisioned application users.
Neither field is individually marked unique.

Do not automatically link accounts by matching email alone.
Normalize email consistently before enforcing uniqueness.

Cognito handles authentication credentials; this application
model does not store user passwords.

## Browser Sessions

- Generate a cryptographically random browser session token.
- Store only its hash in session_token_hash.
- Encrypt retained provider tokens server-side.
- Manage encryption keys separately from the database.
- Store a hash of the session-bound CSRF token.
- Renew the session identifier after authentication.
- Idle timeout: 30 minutes.
- Absolute lifetime: 8 hours from authentication.
- Reject revoked sessions or sessions past either expiry.
- Accepted authenticated activity may extend idle expiry,
  but never beyond absolute expiry.
- Concurrent activity updates must not revive expired or
  revoked sessions.
- Disabling an account revokes its application sessions.
- Check current account status and permissions on protected requests.
- Never expose session records or provider tokens through
  ordinary user, booking, or resource endpoints.
- Remove expired session records through a controlled cleanup job,
  preserving records referenced by unfinished revocation jobs.

The initial version does not silently refresh provider tokens.
Provider-token expiry is separate from application-session expiry.

The encrypted_provider_tokens field becomes nullable after
revocation or controlled token cleanup. Application-session
validation does not depend on retaining provider tokens.

See [Authentication Design](../security/auth-design.md).

## Additional Integrity and Access Rules

| Rule | Planned enforcement |
|---|---|
| Slot ends after it starts | Database check |
| Tutor slots cannot overlap | PostgreSQL time-range exclusion constraint |
| One tutor profile per user | Unique user_id |
| Referenced records must exist | Foreign keys |
| Only tutors own tutor profiles | Backend role checks |
| Only active learners create bookings | Backend account and role checks |
| Only future published slots can be booked | Transaction-coordinated validation |
| Reserved slot times cannot silently change | Controlled transactional workflow |
| cancelled_at exists exactly when status is cancelled | Database check |
| File size is positive | Database check |
| Notification attempts are nonnegative | Database check |
| Resource access follows booking permissions | Backend ownership and role checks |
| Referenced booking history is preserved | Restricted hard deletion |
| One revocation job per session | Unique session_id |
| Revocation attempts range from zero to three | Database check |
| Terminal revocation jobs contain no token or claim | Database check |
| Unfinished jobs retain their referenced session | Restricted session deletion |

Foreign keys do not enforce roles, ownership, or all business rules.

## Resources and Notifications

Store uploaded file bytes in private object storage.
Store metadata and storage keys in PostgreSQL, not permanent
public download URLs.

Reminder processing must recheck booking status before dispatch.
Cancellation must suppress pending reminders where possible.

Worker coordination, safe retries, duplicate delivery handling,
and cancellation-versus-dispatch races are documented in
[Reminder Processing](../architecture/reminder-processing.md).

Implementation and verification remain pending.

## Reminder Worker Alignment

- Enforce uniqueness on
  (booking_id, recipient_id, type, channel).
- Initialize next_attempt_at to scheduled_at.
- Claim due work atomically using short transactions.
- Populate claim_token and lease_expires_at while processing.
- Commit the claim before contacting SES.
- Only the current claim owner may finalize its attempt.
- Clear claim and lease fields when processing ends.
- Recover eligible work after an expired lease.
- Record provider_message_id when SES accepts the email.
- sent_at records provider acceptance, not confirmed delivery.
- Store only sanitized error details.
- Add indexes supporting due-work and expired-lease lookup.
- Email retries may cause duplicates after uncertain outcomes;
  exactly-once delivery is not guaranteed.

See [Reminder Processing](../architecture/reminder-processing.md).

## Provider Revocation Jobs

### Creation

After validating the session, CSRF token, and Origin,
one database transaction must:

1. Mark the local application session revoked.
2. Create its provider-revocation job.
3. Transfer the refresh token into the encrypted job payload.
4. Clear the session's retained provider-token bundle.

The session_id foreign key is required and unique.
A concurrent or repeated operation must not create another
job for the same session.

Only after commit may the application report successful local
logout and clear the browser cookie.

Provider communication happens after commit.
A failed local transaction must not produce a false
logout-success response.

### Initial Values

- status: pending.
- attempts: zero.
- next_attempt_at: database creation time.
- deadline_at: 15 minutes after creation.
- claim_token: null.
- lease_expires_at: null.
- last_error_code: null.
- encrypted_refresh_token: required while work remains actionable.

### Claims and Retries

The immediate logout handler and background worker use the same
atomic claim mechanism.

- Claim due work using a short database transaction.
- Set status to processing.
- Generate a unique claim_token.
- Set a 30-second lease.
- Increment attempts when claiming work.
- Commit before contacting Cognito.
- Apply a 3-second total network timeout.
- Disable hidden HTTP-client retries.
- Only the current claim owner may record an outcome.
- Recover expired claims only within the attempt limit and deadline.

Allow at most three attempts, including the immediate attempt.

Retry transient network failures, timeouts, HTTP 429, and HTTP 5xx.
Schedule retries after 1 minute and then 5 minutes, respecting
a longer Retry-After value without exceeding the deadline.

Do not begin an attempt at or after deadline_at.
Treat HTTP 200 as completion.
Other HTTP 4xx responses are terminal request or configuration errors.

A lost response is uncertain. A later attempt may repeat
revocation of the same refresh token.

### Terminal Outcomes and Cleanup

On success, mark the job succeeded.
On terminal error, exhausted attempts, or deadline expiry,
mark the job failed.

For either terminal status:

- Erase encrypted_refresh_token.
- Clear claim_token and lease_expires_at.
- Retain only sanitized diagnostic metadata.
- Never restore the local application session.

A cleanup sweep must finalize overdue jobs, including processing
jobs abandoned after a crash. It must also finalize jobs with
exhausted attempts once any live claim has ended.

Terminal cleanup invalidates the claim so a late handler cannot
overwrite the terminal outcome.

A late provider response may mean remote revocation succeeded
after the local job was recorded as failed. Logs must not claim
that failed or uncertain work proves the provider token is valid.

Retain terminal job metadata for 7 days, then delete it.
Use created_at plus 7 days as the initial retention cutoff.

Session deletion must not cascade-delete unfinished jobs.
Referenced terminal jobs must be deleted before their session
record can be removed.

Alert on failed and overdue jobs without exposing secrets.

### Storage and Access

- Restrict access to encrypted refresh-token payloads.
- Manage encryption keys separately from PostgreSQL.
- Never log tokens, client secrets, cookies, or authorization headers.
- Do not expose jobs through public API endpoints.
- Index pending work by status and next_attempt_at.
- Index processing work by lease_expires_at.
- Index deadline_at for cleanup.
- Enforce attempts between zero and three.
- Require claim_token and lease_expires_at while processing.
- Require both claim fields to be null outside processing.
- Require encrypted_refresh_token to be null for terminal statuses.

The shared background-worker service handles reminders and
revocation through separate bounded batches.

See [Authentication Design](../security/auth-design.md)
for the logout contract and provider limitations.

## Planned Verification

1. Reject invalid foreign-key references.
2. Reject duplicate tutor profiles and identity pairs.
3. Reject invalid or overlapping slots.
4. Confirm concurrent booking attempts cannot double-book.
5. Confirm cancellation permits eligible rebooking.
6. Deny cross-user resource access.
7. Verify session expiry and revocation.
8. Verify disabled accounts cannot use existing sessions.
9. Verify session data and provider tokens are not exposed.
10. Verify reminder cancellation and retry behaviour.
11. Verify logout and job creation commit atomically.
12. Reject duplicate revocation jobs for one session.
13. Verify concurrent handlers cannot own the same live claim.
14. Verify abandoned claims recover within retry limits.
15. Verify deadline and attempt exhaustion erase job tokens.
16. Verify late handlers cannot overwrite terminal outcomes.
17. Verify session cleanup preserves unfinished jobs.
18. Verify provider failure never restores local access.

These checks have not yet been executed.

## Design Alignment Status

- OpenAPI v0.2.1 documents cookie sessions, CSRF protection,
  and durable provider-revocation handling.
- Identity mapping and shared sessions are included in this model.
- Booking retries use the documented reconciliation approach.
- Reminder scheduling, claims, and retries are documented.
- Notification worker fields are included in this model.
- Provider-revocation jobs and token cleanup are included.
- Silent provider-token refresh is outside the initial scope.

Migrations, database constraints, authorization, and worker
behaviour require implementation and testing.

## Learning Outcome

The model separates identity, availability, reservations,
resources, reminders, sessions, and revocation jobs into
related tables.

Primary keys identify records, foreign keys connect them,
and database constraints protect important integrity rules.
Backend authorization remains necessary on every protected request.

Durable jobs separate immediate local logout from provider
communication and preserve bounded retry work across restarts.