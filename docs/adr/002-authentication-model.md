# ADR-002 — Authentication Model

Context: Learners, tutors, and admins need secure sign-in,
account recovery, and clearly enforced access boundaries.

Decision: Use Cognito User Pools with OIDC Authorization Code
flow and PKCE, backend-held provider tokens, and an opaque browser
session cookie; database roles and account status govern access.

Alternatives considered: Self-managed password authentication,
browser-held access tokens, and another managed OIDC provider.

Consequences: Managed identity reduces password-handling work,
but requires shared sessions, CSRF protection, token renewal,
logout handling, and alignment of the API and data model.