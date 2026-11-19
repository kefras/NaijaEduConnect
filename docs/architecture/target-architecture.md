# Booking Platform — Target AWS Architecture

Status: Proposed architecture; not deployed or verified.

## Scope

The resilient target spans two Availability Zones.
A smaller lab deployment will document any reduced redundancy.

## Architecture Diagram

```mermaid
flowchart TD
    Browser["User browser"]
    DNS["Route 53 DNS"]
    ACM["ACM certificate"]
    Services["Cognito, ECR, Secrets Manager and CloudWatch"]
    S3["Private S3 resource bucket"]
    SES["Amazon SES email service"]

    Browser -.->|"DNS lookup"| DNS

    subgraph VPC["VPC: 10.20.0.0/16"]
        IGW["Internet gateway"]

        subgraph Public["Public subnets across AZ A and AZ B"]
            ALB["One internet-facing ALB across both AZs"]
            NATA["NAT gateway A"]
            NATB["NAT gateway B"]
        end

        subgraph Application["Private application subnets"]
            AppA["AZ A: Fargate application task"]
            AppB["AZ B: Fargate application task"]
            Worker["Fargate reminder worker: one active task"]
        end

        subgraph Database["Isolated database subnets"]
            RDS[("RDS PostgreSQL Multi-AZ primary and standby")]
        end

        Endpoint["S3 gateway endpoint"]

        IGW -->|"Inbound HTTPS"| ALB
        ALB -->|"HTTP 8000"| AppA
        ALB -->|"HTTP 8000"| AppB

        AppA -->|"PostgreSQL TLS 5432"| RDS
        AppB -->|"PostgreSQL TLS 5432"| RDS
        Worker -->|"PostgreSQL TLS 5432"| RDS

        AppA -->|"Outbound connections"| NATA
        AppB -->|"Outbound connections"| NATB
        Worker -.->|"When placed in AZ A"| NATA
        Worker -.->|"When placed in AZ B"| NATB

        NATA --> IGW
        NATB --> IGW

        AppA --> Endpoint
        AppB --> Endpoint
    end

    DNS -.->|"Alias resolves to ALB"| ALB
    ACM -.->|"Certificate on HTTPS listener"| ALB
    Browser -->|"HTTPS 443"| IGW
    IGW -->|"Outbound HTTPS"| Services
    IGW -->|"Worker outbound HTTPS"| SES
    Endpoint --> S3
```

## Diagram Notes

- The ALB is one managed load balancer spanning both public subnets.
- The worker is one active task, placed in either application subnet.
- Dotted worker-to-NAT connections represent alternative placements.
- The worker uses the NAT route associated with its current subnet.
- The worker has no connection from the ALB and no inbound listener.
- Arrows summarize communication paths; responses return over
  established connections.
- Browser redirects to Cognito during sign-in are separate from
  the normal application request path.

## Subnet Plan

| Subnet | AZ | CIDR | Purpose |
|---|---|---|---|
| Public A | A | 10.20.0.0/24 | ALB presence and NAT A |
| Public B | B | 10.20.1.0/24 | ALB presence and NAT B |
| Application A | A | 10.20.10.0/24 | Application task; eligible worker placement |
| Application B | B | 10.20.11.0/24 | Application task; eligible worker placement |
| Database A | A | 10.20.20.0/24 | RDS subnet-group member |
| Database B | B | 10.20.21.0/24 | RDS subnet-group member |

AZ letters are placeholders for the selected account and Region.
All CIDRs are proposed, not existing resources.

## Routing

- Public subnets: default IPv4 route to the internet gateway.
- Application A: default IPv4 route to NAT A.
- Application B: default IPv4 route to NAT B.
- Database subnets: no default internet or NAT route.
- Application route tables associate with the S3 gateway endpoint.
- Local VPC routes support permitted private communication.

## Security Groups

| Group | Inbound access |
|---|---|
| alb-sg | TCP 443 from internet clients; TCP 80 for HTTPS redirect |
| app-sg | TCP 8000 from alb-sg only |
| worker-sg | No inbound connections required |
| db-sg | TCP 5432 from app-sg and worker-sg only |

Outbound rules must permit ALB target health checks, database
connections, and approved application or worker dependencies.

Fargate tasks have no public IP addresses.
RDS public accessibility is disabled.

The database is never directly reachable from the internet.

## User Request Path

1. The browser resolves the application hostname through DNS.
2. It establishes HTTPS with the ALB.
3. The ALB forwards the request to a healthy private application task.
4. The application validates the browser session.
5. It checks account status, role, ownership, and business rules.
6. It reads or updates PostgreSQL through a private TLS connection.
7. The result returns through the application and ALB to the browser.

DNS is a lookup service, not a proxy in the HTTP request path.
NAT serves outbound dependencies, not inbound user requests.

## Reminder Processing Path

1. Booking creation also creates its notification record
   within the same database transaction.
2. The worker polls PostgreSQL every 30 seconds.
3. It claims due notifications using database locking and leases.
4. It rechecks booking eligibility before dispatch.
5. It calls the SES HTTPS API through its subnet's NAT gateway.
6. It records acceptance, failure, or retry information.

The booking response does not wait for email delivery.

See [Reminder Processing](reminder-processing.md) for retry,
lease recovery, cancellation races, and delivery limitations.

## TLS Boundaries

- Browser to ALB: HTTPS; TLS terminates at the ALB.
- ALB to application: private HTTP on port 8000.
- Application and worker to PostgreSQL: TLS with certificate verification.
- Application and worker to external service APIs: HTTPS.

The ALB-to-application hop is unencrypted.
This design must not be described as end-to-end TLS.

## Application and Identity

The frontend and backend share one origin.
Cognito provides managed sign-in.

The backend retains provider tokens and issues an opaque
browser-session cookie. Shared sessions initially use PostgreSQL,
allowing either application task to handle a request.

Current database roles and account status govern authorization.
State-changing browser requests require CSRF protection.

Cognito, SES, and other regional managed services are not
placed inside these subnets.

See [Authentication Design](../security/auth-design.md).

## Worker Permissions

The worker uses a dedicated security group and task role.

Its database user receives only the permissions required
for reminder processing. Its AWS task role permits sending
through the approved SES identity and accessing required
supporting resources.

Do not store AWS access keys in the image.
Application users cannot invoke a public reminder-send endpoint.

## Resilience

- Target one healthy application task in each AZ.
- Use ALB health checks and ECS task replacement.
- Explicitly configure an RDS Multi-AZ DB instance deployment.
- The database standby supports failover, not read scaling.
- Configure backups and test restoration separately.
- Configure the worker service with both application subnets.
- Initially run one active worker; replacement can cause delay.
- Recover abandoned work using database claim leases.
- Do not claim exactly-once email delivery.

## Related Design Decisions

- Containers: ECS Fargate for the application and reminder worker.
- Authentication: Cognito with backend-managed browser sessions.
- Database: RDS PostgreSQL with booking integrity constraints.
- Booking retries: reconcile uncertain outcomes through the
  authenticated learner's booking list.
- Reminders: PostgreSQL-backed work queue and SES delivery.

See:
- [Architecture Decisions](../adr/)
- [Booking Retries](booking-retries.md)
- [Reminder Processing](reminder-processing.md)
- [Threat Model](../security/threat-model.md)
- [Targets and Cost](targets-and-cost.md)

## Remaining Design Review

- Include worker compute and SES usage explicitly in cost assumptions.
- Reconcile outdated pending statements across the documents.
- Verify shared-session expiry and revocation across app instances;
  silent provider-token refresh is outside the initial scope.
- Confirm acceptance checks and record unresolved risks.

## Implementation Verification

Networking, TLS, authorization, booking concurrency, reminder
processing, failover, and restoration still require implementation
and testing.