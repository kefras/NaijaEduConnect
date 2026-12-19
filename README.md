# NaijaEduConnect

**Connect. Learn. Grow.**

NaijaEduConnect is an education and tutoring platform designed to connect learners with tutors, academic support and educational resources.

The platform supports tutor discovery, availability management, session bookings, learner and tutor profiles, and role-specific dashboards.

## Project Status

The application is under active development. The following capabilities have been implemented:

- User authentication using Amazon Cognito with OAuth 2.0 / OpenID Connect.
- Backend-managed sessions and protected authentication cookies.
- Role-based access control for learners, tutors and administrators.
- Learner and tutor profile management.
- Tutor availability creation, editing, publishing and management.
- Booking management and role-aware booking views.
- Private learning-resource uploads using Amazon S3 presigned URLs.
- Role-specific dashboards and platform activity summaries.
- Background notification processing and Amazon SES email integration.

**Verification note:** Email template and delivery infrastructure are implemented, but successful end-to-end reminder delivery remains under validation.

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React, JavaScript, Vite |
| Backend | Node.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Amazon Cognito, OAuth 2.0 / OIDC |
| Session management | Backend-managed sessions and secure cookies |
| File storage | Amazon S3 |
| Email | Amazon SES |
| Infrastructure | Terraform |
| Containerisation | Docker |
| Deployment target | Amazon ECS Fargate |

## User Roles

- **Learner:** Discover tutors, manage a profile, book sessions and access learning resources.
- **Tutor:** Manage a profile, publish availability, manage bookings and share learning resources.
- **Admin:** Oversee platform users, bookings and platform activity.

Access to protected operations is enforced by the backend. Frontend visibility alone is not used as an authorization control.

## Repository Structure

| Path | Purpose |
|---|---|
| `apps/frontend` | React web application |
| `apps/backend` | API and application services |
| `docs/requirements` | Product requirements |
| `docs/data-model` | Database model and ERD |
| `docs/api` | OpenAPI contract |
| `docs/architecture` | Architecture and processing designs |
| `docs/security` | Authentication and threat model |
| `docs/adr` | Architecture decision records |
| `docs/operations` | Backup and recovery procedures |
| `infra/terraform` | Infrastructure definitions |
| `scripts` | Development and maintenance utilities |

## Selected Architecture

The target cloud architecture uses:

- Amazon ECS Fargate for containerised application services.
- Application Load Balancer for application traffic.
- AWS Certificate Manager for HTTPS certificates.
- Private application subnets.
- Amazon RDS PostgreSQL in isolated database subnets.
- Amazon Cognito for managed authentication.
- Private Amazon S3 storage for learning resources.
- Background processing for reminders and provider-revocation tasks.
- Terraform for infrastructure provisioning.

The production architecture is a deployment target. Its inclusion here does not imply that all production infrastructure has been provisioned or verified.

## Local Development

The repository is developed as a monorepo.

Open the project root in Visual Studio Code and use PowerShell for local development.

Application-specific installation, startup and environment configuration instructions should be followed from the respective frontend and backend package configuration and environment examples.

Never commit `.env` files, AWS credentials, Cognito secrets, provider tokens or other sensitive configuration.

## Security Considerations

- Authentication is handled through Cognito and the backend authentication flow.
- Session tokens are managed server-side.
- Session cookies use appropriate security attributes.
- CSRF protection is applied to protected state-changing operations.
- Backend middleware enforces user roles and resource ownership.
- Learning resources use controlled S3 access rather than public bucket access.
- Secrets and cloud credentials must remain outside source control.

## Verification

Before committing changes, run:

```powershell
git diff --check
git --no-pager diff --stat
git status
```

Run the relevant frontend and backend tests before considering a change complete.

## Development Roadmap

Current development priorities include:

1. Complete and verify the application branding.
2. Complete frontend and backend regression testing.
3. Validate end-to-end email reminder delivery.
4. Containerise the frontend and backend.
5. Provision and validate cloud infrastructure using Terraform.
6. Implement and verify CI/CD workflows.
7. Deploy and test the application in the target AWS environment.

## Project Identity

**Product:** NaijaEduConnect
**Tagline:** Connect. Learn. Grow.
**Category:** Education Technology
**Purpose:** Connecting learners with tutors and organised academic support.
