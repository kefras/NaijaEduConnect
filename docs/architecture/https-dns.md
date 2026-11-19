# HTTPS, DNS and Edge Design

Status: Proposed design; configuration and testing pending.

## Domain and DNS

Use booking.example.com as a placeholder until the actual
application hostname is selected.

Create a Route 53 alias record pointing to the Application
Load Balancer, not to individual application task IPs.

DNS resolves the hostname; it does not proxy HTTP requests.

## Single Application Origin

Serve the frontend, API, and authentication routes under
one HTTPS origin.

This supports the backend-managed browser-session model.

## TLS Certificate

Request an ACM certificate covering the actual application
hostname in the same AWS Region as the ALB.

Use DNS validation and retain the validation records needed
for managed certificate renewal.

## Load Balancer Listeners

- Port 80: redirect to HTTPS without serving application content.
- Port 443: terminate TLS using the ACM certificate and forward
  requests to healthy application targets.
- Select a current TLS security policy during implementation.

## Connection Boundaries

| Connection | Protocol |
|---|---|
| Browser to ALB | HTTPS on port 443 |
| ALB to application | Private HTTP on port 8000 |
| Application to PostgreSQL | TLS on port 5432 with certificate verification |
| Application to external service APIs | HTTPS |

TLS terminates at the ALB.

The ALB-to-application hop is unencrypted, so this is not
end-to-end TLS. Encrypting that hop would require HTTPS
targets and application-side certificates.

The application must trust forwarded scheme and client
headers only from its configured trusted proxy path.

## Browser Sessions

Session cookies use Secure, HttpOnly, and SameSite=Lax.
Do not set a broad parent-domain cookie scope.

Protect state-changing requests with CSRF validation and
appropriate origin checks.

Do not cache private account, booking, authentication, or
session responses in shared caches.

## Database Isolation

The database is never directly reachable from the internet.

Enforce all of the following:

- RDS public accessibility is disabled.
- Database subnets have no default internet or NAT route.
- The database security group accepts TCP 5432 only from
  the application security group.
- Database credentials are not exposed to browsers.

## CDN Decision

Defer CloudFront initially.

Consider it later for public versioned static assets if
measurements justify it. Do not publicly cache private
bookings, dashboards, authentication responses, or resources.

If CloudFront is introduced, update the architecture,
cache policies, origin protection, and certificate plan.

## Planned Verification

- Confirm DNS resolves to the intended ALB.
- Confirm the certificate matches the application hostname.
- Confirm HTTP redirects to HTTPS.
- Confirm the browser accepts the certificate.
- Inspect session cookie attributes.
- Verify application and database network restrictions.
- Verify database TLS certificate validation.
- Confirm private responses use appropriate no-store headers.