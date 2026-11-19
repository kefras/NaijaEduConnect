# SIWES Booking Platform

A platform for booking individual tutoring sessions,
sharing learning resources, and delivering session reminders.

## Project Status

Design baseline committed locally.

Application implementation, infrastructure deployment, security
testing, performance testing, and recovery exercises have not started.

Cost figures and service objectives are planning assumptions.

## User Roles

- Learner: browse tutors, book sessions, and access own resources.
- Tutor: manage own availability and session resources.
- Admin: manage accounts and oversee platform activity.

## Repository Strategy

Use one monorepo for application code, infrastructure, tests,
scripts, and design documents.

This allows related API, database, application, and infrastructure
changes to be reviewed together. Separate repositories can be
considered if independent teams or release cycles require them.

## Folder Structure

| Path | Purpose |
|---|---|
| apps/backend | API and application logic |
| apps/frontend | Browser interface |
| infra/terraform | AWS infrastructure definitions |
| docs/requirements | Product requirements |
| docs/data-model | Database model and ERD |
| docs/api | OpenAPI contract |
| docs/architecture | Architecture, processing designs, and costs |
| docs/security | Authentication and threat model |
| docs/adr | Architecture decision records |
| docs/operations | Backup and recovery procedures |
| tests | Cross-component tests |
| scripts | Development and maintenance utilities |

Empty implementation directories contain .gitkeep placeholders.

## Branching Strategy

- main: reviewed project baseline.
- feat/<name>: application or infrastructure features.
- fix/<name>: corrections.
- docs/<name>: documentation and design changes.

Create short-lived branches from an up-to-date main branch.
Review the diff and run relevant checks before merging.
Use pull requests once a remote repository is configured.

The docs/design-baseline and docs/design-alignment branches
record the initial design work. Their existence does not mean
their changes have already been merged into main.

Use descriptive commits such as:

- docs: update database model
- feat: add availability browsing
- fix: reject overlapping tutor slots

Never commit credentials, provider tokens, or local secret files.

## Design Documents

- [Product brief](docs/requirements/product-brief.md)
- [Data model and ERD](docs/data-model/erd.md)
- [OpenAPI contract](docs/api/booking-platform-openapi.yaml)
- [Target AWS architecture](docs/architecture/target-architecture.md)
- [HTTPS and DNS](docs/architecture/https-dns.md)
- [Booking retries](docs/architecture/booking-retries.md)
- [Reminder processing](docs/architecture/reminder-processing.md)
- [Authentication design](docs/security/auth-design.md)
- [Threat model](docs/security/threat-model.md)
- [Architecture decisions](docs/adr/)
- [Service targets and costs](docs/architecture/targets-and-cost.md)
- [Backup and recovery](docs/operations/backup-recovery.md)

## Selected Architecture

- Docker containers on Amazon ECS Fargate.
- Application Load Balancer with ACM HTTPS.
- Private application subnets.
- RDS PostgreSQL in isolated database subnets.
- Cognito managed login with backend-managed browser sessions.
- Private S3 resource storage.
- Shared background worker for reminders and provider revocation.
- Terraform for infrastructure definitions.

The resilient target spans two Availability Zones.
The smaller lab has explicitly reduced redundancy.

## Local Toolchain

Versions observed on the development laptop on 19 November 2026:

| Tool | Observed version |
|---|---|
| Git | 2.53.0.windows.3 |
| Python | 3.14.7 |
| Docker CLI | 29.9.2 |
| Docker Compose | 5.6.1 |
| Terraform | 1.16.6 |
| AWS CLI | 2.37.6 |

These are inventory results, not application compatibility guarantees.

CLI version checks do not verify Docker Engine availability,
AWS authentication, or cloud permissions.

Application dependencies and reproducible runtime versions will
be selected and pinned during implementation.

## Local Development

Open the repository root in VS Code and use PowerShell.

Application startup instructions will be added when working
application code and local container configuration exist.

No cloud deployment is required to review the design documents.

## Verification

Before committing, review changes with:

    git diff --check
    git --no-pager diff --stat

After committing, inspect:

    git status

Implementation-specific tests will be added with working features.
No application, security, availability, or recovery result is
claimed by this repository's design documentation.