# ADR-001 — Container Platform

Context: The platform needs consistent application packaging,
local development, and practical container deployment experience.

Decision: Package the application with Docker and run it on ECS
Fargate behind an ALB, using private application subnets.

Alternatives considered: Lambda with API Gateway, containers on
EC2, and Kubernetes on EKS.

Consequences: Fargate reduces host-management work and containers
support consistent packaging, but images, health checks, scaling,
deployments, and provisioned-capacity costs remain our responsibility.