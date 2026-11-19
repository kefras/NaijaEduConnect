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
- Renew the session identifier after authentication.
- Proposed idle timeout: 30 minutes.
- Proposed absolute session lifetime: 8 hours.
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

## Account Lifecycle

Public registration creates learners only. Administrators
assign tutor roles. Create the initial administrator through
a controlled setup process.

Disabling an account invalidates its application sessions.
Read current permissions on each protected request so role
changes apply to subsequent requests.

Logout invalidates the local session, clears its cookie,
revokes the relevant refresh capability, and ends the
Cognito managed-login session where supported.

Previously issued tokens may remain valid at independent
verifiers until expiry unless additional revocation checks apply.

## Pending Alignment

- Replace provisional bearer authentication in OpenAPI
  with the browser-session cookie model.
- Document login start, callback, logout, and CSRF handling.
- Document Cognito-managed registration and recovery.
- Add issuer-subject identity mapping to the data model.
- Add shared session storage to the data model.
- Verify logout, expiry, role changes, account disablement,
  CSRF rejection, and cross-user access restrictions.