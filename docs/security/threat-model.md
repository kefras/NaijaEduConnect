# Architecture Review and Threat Model

Status: Design review only. Controls require implementation
and verification.

## Scope and Assets

The review covers the browser, public ALB, private application
tasks, isolated PostgreSQL database, Cognito authentication,
server-side sessions, and private S3 resources.

Protected assets include identities, session credentials,
personal information, bookings, learning resources, database
credentials, and AWS permissions.

## Trust Boundaries

- Internet browser to public ALB.
- ALB to private application.
- Application to isolated database.
- Application to external identity and AWS services.
- One user's records to another user's private records.

## Well-Architected Review

| Pillar | Design measures | Verification still needed |
|---|---|---|
| Security | HTTPS, private networking, managed identity, backend permissions, restricted IAM, protected secrets | Access-control, CSRF, session, file-access, and network tests |
| Reliability | Two-AZ target, health checks, shared sessions, Multi-AZ RDS, booking constraints | Task replacement, failover, backup restoration, and connection recovery |
| Performance efficiency | Pagination, indexes, connection pooling, asynchronous reminders | Representative load tests and query analysis |
| Cost optimization | Separate lab and resilient configurations, defer CDN, use S3 gateway endpoint | Refined estimate, budget alerts, and cleanup checks |
| Operational excellence | Version-controlled designs, planned Terraform, structured logs, automated deployment | Alarms, runbooks, rollback, and recovery exercises |
| Sustainability | Right-sizing, bounded retention, removal of unused lab resources | Utilization review and capacity adjustments |

## Top Five Risks

### 1. Broken Access Control

Scenario: A learner requests another learner's booking or
attempts an administrator operation.

Mitigation:
- Deny access by default.
- Check current account status and permissions on every request.
- Enforce record ownership and booking participation.
- Keep resource storage private.

Verification:
Attempt cross-user booking and file access, tutor access to
another tutor's slots, and learner access to admin operations.

### 2. Account or Session Abuse

Scenario: An attacker steals credentials or a session, or
tricks a browser into submitting an unwanted action.

Mitigation:
- Cognito authentication and administrator MFA.
- Secure, HttpOnly, SameSite cookies.
- CSRF protection and appropriate origin checks.
- Session rotation, expiry, and invalidation.
- Login throttling and safe rendering to reduce XSS.
- Exclude credentials and tokens from logs.

Verification:
Test expired sessions, logout, account disablement, missing
CSRF tokens, cookie settings, and repeated login attempts.

### 3. Injection or Unsafe Uploads

Scenario: Crafted input changes a query, or an uploaded file
contains harmful content.

Mitigation:
- Parameterized database queries.
- Strict input validation.
- Upload size and file-type limits.
- Validate actual file content, not just its extension.
- Private storage and safe download headers.
- Add malware scanning before accepting untrusted public uploads.

Verification:
Use controlled injection tests and upload oversized,
unsupported, or mismatched files.

Residual risk:
Allowed file types can still contain harmful content;
type validation alone does not establish file safety.

### 4. Booking Races and Retry Confusion

Scenario: Concurrent requests claim one slot, or a booking
succeeds but its response is lost before reaching the learner.

Mitigation:
- Partial unique index for reserved slots.
- Transactions coordinated with slot changes.
- Database protection against overlapping tutor slots.
- Return clear conflicts.
- Define retry reconciliation or an idempotency-key contract.

Verification:
Submit concurrent requests for the same slot and confirm
at most one reservation succeeds. Simulate a lost response
and verify that the original booking can be identified.

Residual risk:
The current API draft prevents duplicate reservations but
does not yet define idempotent replay.

### 5. Service Disruption or Data Loss

Scenario: A task or AZ fails, traffic exhausts connections,
or an accidental change damages stored data.

Mitigation:
- Two-AZ target and health checks.
- Bounded connection pools and request timeouts.
- Rate limits and monitored capacity.
- Automated backups and controlled migrations.
- Tested restore and rollback procedures.

Verification:
Stop a task, run load tests, exercise failover, and restore
a backup into an isolated environment.

Residual risk:
Multi-AZ does not replace backups or guarantee zero downtime.
A reduced lab configuration has lower resilience.

## Design Decisions Resolved

- OpenAPI v0.2.0 uses browser sessions and CSRF protection.
- The ERD includes issuer-subject identity mapping and shared sessions.
- Booking retries use reconciliation; idempotent replay is deferred.
- Reminder processing uses a PostgreSQL-backed worker and SES.
- The ERD includes notification claims, leases, and retry fields.
- The architecture includes the worker, SES, and worker database access.

## Outstanding Design Actions

- Initial sessions use fixed absolute expiry without silent provider-token refresh.
- Provider revocation uses durable jobs with bounded retries; see [Authentication Design](auth-design.md).
- Backup and recovery procedures are defined in [Backup and Recovery](../operations/backup-recovery.md); implementation and restore testing remain outstanding.
- Include worker compute and SES usage in cost assumptions.
- Reconcile remaining outdated document references.

## Implementation Acceptance Checks

- Reject unauthorized roles and cross-user record access.
- Verify session expiry, logout, account disablement, and CSRF protection.
- Verify booking concurrency and uncertain-outcome reconciliation.
- Verify notification claims, retries, cancellation, and crash recovery.
- Test task replacement, database failover, and backup restoration.
- Measure latency, error rates, and actual operating costs.

## Review Outcome

The selected authentication, booking-retry, and reminder
designs are documented consistently across the main artefacts.

Final design sign-off remains pending the outstanding actions.
Recorded controls are not evidence of successful implementation.

No penetration testing, failover testing, load testing,
or backup-restoration testing has been completed.