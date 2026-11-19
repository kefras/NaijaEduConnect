# Authentication and Access Design

Status: Selected design; implementation and security testing pending.

## Authentication Model

Use Amazon Cognito User Pools for managed sign-in through
OpenID Connect Authorization Code flow with PKCE.

The backend handles the login callback and retains provider
tokens server-side. The browser receives an opaque session
identifier in a Secure, HttpOnly, SameSite=Lax cookie.

The frontend and backend share one origin. State-changing
requests require CSRF protection and appropriate origin checks.

## Identity and Session Handling

- Validate login state, nonce, and PKCE during the login flow.
- Use a maintained OIDC library to validate provider responses.
- Identify accounts using the verified issuer and subject pair.
- Never automatically link accounts using email alone.
- Store shared sessions in PostgreSQL initially.
- Store a hash of the random session identifier.
- Encrypt retained provider tokens at rest.
- Manage encryption keys separately from the database.
- Renew the session identifier after authentication.
- Proposed idle timeout: 30 minutes.
- Proposed absolute session lifetime: 8 hours.
- Idle expiry must never exceed absolute expiry.
- Require MFA for administrator accounts.
- Never log passwords, tokens, authorization codes, or session IDs.

## Authorization

The application database is authoritative for roles and
account status.

Every protected request checks:

1. Session validity.
2. Current account status.
3. Required role or permission.
4. Record ownership or session participation.
5. Business rules.

Deny access unless explicitly permitted. Frontend controls
do not replace backend authorization.

## Permissions

| Action | Learner | Tutor | Admin |
|---|---|---|---|
| Browse public tutors and slots | Yes | Yes | Yes |
| Update own basic profile | Yes | Yes | Yes |
| Book sessions | Own account | No | No |
| View bookings | Own | Their sessions | All |
| Manage availability | No | Own | Read only |
| Cancel eligible future bookings | Own | No | Any |
| Upload resources | No | Their confirmed/completed sessions | No |
| Download resources | Own bookings | Their sessions | Yes |
| Delete resources | No | Their sessions | Yes |
| Manage roles and account status | No | No | Yes |

Role checks do not replace ownership checks. A learner cannot
access another learner's bookings, and a tutor cannot manage
another tutor's availability.

## Account Lifecycle

Public registration creates learners only. Administrators
assign tutor roles. Create the initial administrator through
a controlled setup process.

Disabling an account invalidates its application sessions.
Read current permissions on each protected request so role
changes apply to subsequent requests.

Logout invalidates the local session and clears its cookie.
The backend attempts provider refresh-token revocation and
returns a trusted Cognito logout URL for browser navigation.

Local logout must not depend on successful provider communication.
Provider revocation failures require bounded, secure retry handling.

Previously issued tokens may remain valid at independent
verifiers until expiry unless additional revocation checks apply.

## Design Alignment Status

- OpenAPI v0.2.0 documents managed-login start, callback,
  CSRF-token issuance, and logout using browser sessions.
- The data model includes issuer-subject identity mapping
  and shared server-side sessions.
- Cognito-managed screens handle registration, verification,
  credential entry, and password recovery.

## Session Lifetime and Provider Tokens

The initial version does not silently refresh Cognito tokens.

Cognito establishes identity during sign-in. After successful
authentication, the backend creates an independent application
session stored in PostgreSQL.

Every protected request checks the application session, current
account status, role, ownership, and applicable business rules.

- Idle timeout: 30 minutes.
- Absolute lifetime: 8 hours from authentication.
- Accepted authenticated activity may extend idle expiry,
  but never beyond absolute expiry.
- Expired or revoked sessions require a new login flow.
- Provider-token expiry does not extend or renew an application
  session and is not used as its expiry clock.
- Provider tokens are never used as browser API credentials.
- No application instance performs background provider refresh.
- Retained provider tokens remain encrypted and are used only
  where required for the documented logout/revocation process.

Concurrent activity must update idle expiry atomically.
An activity update must never clear revoked_at, revive an
expired session, or extend absolute expiry.

The backend does not require sticky sessions: either application
instance reads the same PostgreSQL session record.

If future features require provider API access or silent refresh,
a separate design must define refresh-token rotation, concurrent
refresh coordination, and recovery from uncertain outcomes.

## Provider Revocation Failure Handling

Local logout and provider revocation are separate operations.

After validating the session, CSRF token, and Origin, the backend
uses one PostgreSQL transaction to:

1. Mark the application session revoked.
2. Create one provider-revocation job for that session.
3. Retain an encrypted copy of the refresh token in the job.

Only after this transaction commits may the backend report
successful local logout and clear the browser cookie.
If the transaction fails, return a dependency error rather
than claiming the session was invalidated.

The backend may immediately attempt the durable job, with a
3-second total network timeout. Otherwise, the background
worker processes it. Provider failure does not undo logout.

### Durable Job

Use a provider_revocation_jobs table with:

- id: UUID primary key.
- session_id: UUID foreign key, unique.
- encrypted_refresh_token: encrypted text, nullable after cleanup.
- status: pending, processing, succeeded, or failed.
- attempts: integer, initially zero.
- next_attempt_at: timestamp.
- claim_token: nullable UUID.
- lease_expires_at: nullable timestamp.
- deadline_at: timestamp, 15 minutes after creation.
- last_error_code: nullable sanitized error code.
- created_at: timestamp.

The immediate handler and worker use the same atomic claim
operation. Claim due work using a short database transaction,
a unique claim token, and a 30-second lease.

Commit the claim before contacting Cognito. Never hold a
database transaction open during the network request.

Increment attempts when claiming work. Only the current claim
owner may record an outcome. Expired claims may be reclaimed
within the attempt limit and deadline.

### Retry Policy

- Maximum: three attempts in total, including the immediate attempt.
- Retry transient network errors, timeouts, HTTP 429, and HTTP 5xx.
- First retry: after 1 minute.
- Second retry: after 5 minutes.
- Respect a longer Retry-After value when supplied.
- Do not start an attempt after deadline_at.
- Treat HTTP 200 as successful completion.
- Other HTTP 4xx responses are terminal configuration/request errors.
- Disable hidden HTTP-client retries so the attempt limit is explicit.

A lost response is an uncertain outcome. A later attempt may
repeat revocation of the same refresh token.

### Cleanup and Access

On success, terminal failure, exhausted attempts, or deadline
expiry, erase the encrypted token and clear claim fields.

Record and alert on terminal failures without logging tokens,
client secrets, cookies, or authorization headers.

Application and worker credentials must have only the access
needed for their duties. Encryption keys are managed separately
from PostgreSQL.

Session cleanup must preserve records referenced by unfinished
jobs. Terminal job metadata is retained for 7 days, then deleted.

The existing background-worker service processes these jobs
alongside reminders, using separate handlers and bounded batches.
Revocation jobs must not starve reminder processing.

Browser navigation to the trusted Cognito logout URL remains
a separate step. Local logout does not claim that provider
logout or global token revocation has completed.

### Planned Verification

- Provider outage does not restore a revoked local session.
- A crash after the logout transaction leaves a recoverable job.
- Concurrent handlers cannot both own the same live claim.
- Lost responses can be retried safely.
- Attempts and retention remain bounded.
- Terminal jobs contain no retained refresh token.
- Database failure does not produce a false logout-success response.

These checks are planned and have not been executed.

## Remaining Work

- Implement authentication, session management, and authorization.
- Verify logout, expiry, role changes, account disablement,
  CSRF rejection, and cross-user access restrictions.

## Related Documents

- [Data Model](../data-model/erd.md)
- [API Contract](../api/booking-platform-openapi.yaml)
- [Target Architecture](../architecture/target-architecture.md)
- [Threat Model](threat-model.md)