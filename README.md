# SIWES Booking Platform

A platform for booking individual tutoring sessions,
sharing learning resources, and delivering session reminders.

## Status

Design phase. Application implementation and AWS deployment
have not started.

## Roles

- Learner: browse tutors, book sessions, and access own resources.
- Tutor: manage own availability and session resources.
- Admin: manage accounts and oversee platform activity.

## Proposed architecture

- Docker containers deployed on Amazon ECS Fargate
- Application Load Balancer with ACM HTTPS
- Private application subnets
- RDS PostgreSQL in isolated database subnets
- Cognito authentication with backend-managed browser sessions
- Private S3 resource storage
- Terraform infrastructure definitions

## Repository structure

- apps/backend: API and application logic
- apps/frontend: browser interface
- infra/terraform: AWS infrastructure
- docs: requirements, diagrams, API contract, ADRs, and reviews
- tests: cross-component tests
- scripts: development and maintenance utilities

## Pending design work

- Align OpenAPI authentication with cookie-based sessions.
- Extend the data model for identity mapping and sessions.
- Define booking retry behaviour and reminder execution.
- Finalize cost estimates and review the complete design.

## Local development

Setup instructions will be added during implementation.

## Verification

The application and cloud infrastructure have not yet been tested.