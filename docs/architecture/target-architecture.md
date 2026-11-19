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

        AppA -->|"Outbound connections"| NATA
        AppB -->|"Outbound connections"| NATB
        NATA --> IGW
        NATB --> IGW

        AppA --> Endpoint
        AppB --> Endpoint
    end

    DNS -.->|"Alias resolves to ALB"| ALB
    ACM -.->|"Certificate on HTTPS listener"| ALB
    Browser -->|"HTTPS 443"| IGW
    IGW -->|"Outbound HTTPS"| Services
    Endpoint --> S3
```

## Subnet Plan

| Subnet | AZ | CIDR | Purpose |
|---|---|---|---|
| Public A | A | 10.20.0.0/24 | ALB presence and NAT A |
| Public B | B | 10.20.1.0/24 | ALB presence and NAT B |
| Application A | A | 10.20.10.0/24 | Fargate application |
| Application B | B | 10.20.11.0/24 | Fargate application |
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
| db-sg | TCP 5432 from app-sg only |

Outbound rules must permit target health checks and approved
application dependencies.

Fargate tasks have no public IP addresses.
RDS public accessibility is disabled.

The database is never directly reachable from the internet.

## Request Path

1. The browser resolves the application hostname through DNS.
2. It establishes HTTPS with the ALB.
3. The ALB forwards the request to a healthy private application task.
4. The application validates the browser session.
5. It checks account status, role, ownership, and business rules.
6. It reads or updates PostgreSQL through a private TLS connection.
7. The result returns through the application and ALB to the browser.

DNS is a lookup service, not a proxy in the HTTP request path.
NAT is used for outbound dependencies, not inbound user requests.

## TLS Boundaries

- Browser to ALB: HTTPS; TLS terminates at the ALB.
- ALB to application: private HTTP on port 8000.
- Application to PostgreSQL: TLS with certificate verification.
- Application to external service APIs: HTTPS.

The ALB-to-application hop is unencrypted.
This design must not be described as end-to-end TLS.

## Application and Identity

The frontend and backend share one origin.
Cognito provides managed sign-in.

The backend retains provider tokens and issues an opaque
browser-session cookie. Shared sessions initially use PostgreSQL,
allowing either application task to handle a request.

Cognito and other regional managed services are not placed
inside these subnets.

## Resilience

- Maintain one healthy application task in each AZ.
- Use ALB health checks and ECS task replacement.
- Explicitly configure an RDS Multi-AZ DB instance deployment.
- The database standby supports failover, not read scaling.
- Configure backups and test restoration separately.

## Pending Work

- Define reminder scheduling and worker execution.
- Align the API and data model with browser-session authentication.
- Finalize lab sizing and detailed cost estimates.
- Implement and verify networking, TLS, failover, and recovery.