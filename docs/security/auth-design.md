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

## Remaining Work

- Define secure retry handling for provider revocation failures.
- Implement authentication, session management, and authorization.
- Verify logout, expiry, role changes, account disablement,
  CSRF rejection, and cross-user access restrictions.

## Related Documents

- [Data Model](../data-model/erd.md)
- [API Contract](../api/booking-platform-openapi.yaml)
- [Target Architecture](../architecture/target-architecture.md)
- [Threat Model](threat-model.md)