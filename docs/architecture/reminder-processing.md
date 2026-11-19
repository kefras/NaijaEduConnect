# Reminder Processing Design

Status: Selected initial design; implementation and tests pending.

## Decision

Use a separate ECS Fargate background-worker service.
The worker polls PostgreSQL notifications every 30 seconds
and sends reminders through the Amazon SES HTTPS API.

Use the same application image with a separate worker command.
Do not expose an inbound HTTP endpoint for this worker.

Initially run one worker task. Database coordination must
still support overlapping tasks during deployments.

## Reminder Policy

- Create one learner email reminder per confirmed booking.
- Schedule it for 30 minutes before the session starts.
- If booked within that window, schedule it immediately.
- Never intentionally send a reminder after the session starts.
- Include the session date and clearly labelled time zone.
- Include a link to the application, not private file URLs.
- Email failure must not cancel a confirmed booking.

## Atomic Scheduling

Create the booking and its notification record in the same
database transaction.

Enforce uniqueness on:
(booking_id, recipient_id, type, channel).

The notification table acts as a durable work queue.
A separate message broker is not required initially.

## Worker Processing

1. Find due pending notifications using database time.
2. Claim a small batch in a short transaction using
   SELECT FOR UPDATE SKIP LOCKED.
3. Set status to processing, assign a unique claim token,
   set a two-minute lease, and increment attempts.
4. Commit before making external network calls.
5. Recheck claim ownership, booking status, recipient
   eligibility, and session start time before dispatch.
6. Send through SES using bounded network timeouts.
7. Update the record only if the claim token still matches.

Keep batches small enough to finish within the lease.
Renew leases when necessary and stop processing if ownership
is lost. Do not hold database transactions open during email calls.

## Additional Notification Fields

Add these fields to the notifications entity during alignment:

| Field | Type | Purpose |
|---|---|---|
| next_attempt_at | timestamptz | Earliest next processing time |
| claim_token | uuid, nullable | Identifies the current claim |
| lease_expires_at | timestamptz, nullable | Enables crash recovery |
| provider_message_id | varchar, nullable | Records SES acceptance |

Keep scheduled_at as the original intended reminder time.
Set next_attempt_at to scheduled_at when creating the record.

Claim and lease fields are populated only while processing.
Index due-work lookup and enforce nonnegative attempt counts.

## Outcomes and Retries

- SES acceptance: set status to sent, record sent_at and
  provider_message_id, then clear claim and lease fields.
- sent means accepted for sending, not confirmed delivery.
- Transient failure: return to pending with a later
  next_attempt_at, then clear the claim.
- Permanent failure: mark failed and record a sanitized error.
- Maximum attempts: three total, including the first.
- Retry delays: approximately one minute, then five minutes,
  with jitter, provided the session has not started.
- Suppress late work and record why it was cancelled.
- Expired processing leases may be reclaimed if eligible
  and below the attempt limit.
- Exhausted abandoned work becomes failed.

Disable hidden automatic send retries or include them in
the attempt policy so actual sends remain bounded.

## Cancellation

Cancel the booking and pending notifications in one transaction.

For processing notifications, use a consistent locking order
with the cancellation workflow. If cancellation wins before
final dispatch authorization, suppress the send.

Cancellation may occur after the worker's final check or after
SES accepts the message. An email already in flight cannot
be recalled. Do not promise zero reminders after cancellation.

Record the actual send outcome even if the booking is cancelled.

## Duplicate-Delivery Limitation

The database update and SES send cannot commit atomically.

A worker can crash after SES acceptance but before recording
success. A timeout can also occur after acceptance.

Therefore retries may produce duplicate emails.
Claim leases and unique notification records reduce duplicates
but do not guarantee exactly-once delivery.

Use the notification ID as a provider message tag for
correlation. Treat uncertain outcomes explicitly.

## Network and Permissions

- Run the worker in a private application subnet.
- Use a dedicated worker security group with no inbound rules.
- Permit worker access to PostgreSQL on TCP 5432.
- Update db-sg to allow both app-sg and worker-sg.
- Use PostgreSQL TLS with certificate verification.
- Reach SES through outbound HTTPS using the planned NAT route.
- Use a dedicated task role restricted to the required SES
  sending identity and approved supporting resources.
- Grant only necessary database privileges.
- Do not store AWS access keys in the container.

## Email Readiness

Verify the sending identity and check SES sandbox restrictions,
sending quotas, and recipient eligibility before testing.

Production readiness also requires bounce/complaint handling
and suppression policy; SES acceptance alone does not provide
delivery tracking.

## Monitoring

Record notification ID, attempt, outcome, and processing duration.
Never log credentials, message bodies, or unnecessary personal data.

Monitor:
- Worker health.
- Pending overdue reminders.
- Failed reminders.
- Expired processing leases.
- Provider errors and throttling.

Alert when reminders remain overdue for more than five minutes
during operating periods.

## Architecture and Cost Impact

Add the worker and SES to the target architecture.
Add worker-sg access to the database security rules.

The existing cost estimate does not explicitly include this
always-running worker. Recalculate its compute, logging, email,
and transfer costs before deployment.

Local development uses a local email sink rather than sending
real messages.

## Acceptance Checks

- Booking rollback leaves no reminder record.
- Duplicate scheduling cannot create duplicate reminder rows.
- Concurrent workers cannot hold the same valid claim.
- A crashed worker's lease can be recovered.
- Cancelled and already-started sessions are suppressed.
- Transient failures retry within the attempt limit.
- Permanent failures are recorded without cancelling bookings.
- Lost send responses are treated as uncertain outcomes.
- Logs and alerts identify failed or overdue work.