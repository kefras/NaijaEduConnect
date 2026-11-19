# Non-Functional Targets and Cost Estimate

Status: Planning assumptions; performance measurements and
detailed pricing validation remain outstanding.

Estimate revision: 19 November 2026.

## Expected Usage

| Measure | Initial assumption |
|---|---|
| Registered learners | 100 |
| Registered tutors | 10 |
| Administrators | 2 |
| Daily active users | 30 |
| Concurrent users | 20 |
| Normal API load | 5 requests per second |
| Short burst | 20 requests per second for 60 seconds |

Concurrent users and requests per second are different measures.
These assumptions will be revised after observing actual usage.

## Service Targets

| Measure | Proposed target |
|---|---|
| Availability | 99.5% over a rolling 30-day window |
| API latency | p95 at or below 1 second under the defined workload |
| Unexpected server errors | Below 1% during normal load testing |
| Booking correctness | No duplicate active reservations for one slot |
| Recovery time objective | Restore core service within 2 hours |
| Database recovery point objective | At most 15 minutes of committed database data lost in the defined infrastructure-loss scenario |

The availability and recovery targets apply to the resilient
deployment. An intermittently deployed lab does not claim the
same continuous availability.

A 99.5% time-based availability target allows 216 minutes of
unavailability in 30 days. This is an error budget, not a guarantee.

Recovery from logical corruption may require an older recovery
point and lose more than 15 minutes of legitimate changes.

Recovery targets require suitable backup configuration,
documented procedures, and successful recovery exercises.

See [Backup and Recovery](../operations/backup-recovery.md).

## Measurement Plan

Run the normal load test for 15 minutes after warm-up.

Request mix:

- 70% availability browsing.
- 20% booking-list requests.
- 10% booking creation using distinct available slots.

Prepare enough distinct eligible slots for the entire test.
The normal-load test requires approximately 450 successful
booking creations, plus additional slots for warm-up.

Record the test location, dataset size, deployment configuration,
latency percentiles, timeouts, server errors, and achieved throughput.

Measure successful API round-trip latency and report failures
separately. Exclude file transfers, identity-provider redirects,
and email delivery from this latency target.

Test simultaneous attempts for the same slot separately.
Expected booking conflicts must not be counted as server failures.

Use an external synthetic check every minute to exercise the
application and a lightweight database operation. Document
success criteria and report missing monitoring data separately.

## Rough Latency Budget

| Component | Planning allowance |
|---|---|
| Client-to-AWS round trip | 300 ms |
| ALB and internal routing | 30 ms |
| Application and authorization | 120 ms |
| Database transaction | 100 ms |
| Serialization and contingency | 450 ms |
| Total | 1,000 ms |

These allocations are not measurements. Component p95 values
cannot simply be added to establish overall p95 performance.

## Background Processing Assumptions

One shared background-worker service handles:

- Reminder dispatch through SES.
- Provider-revocation jobs.
- Associated claim recovery and cleanup sweeps.

Use separate handlers and bounded batches so revocation jobs
do not starve reminders.

Initially size the worker at 0.25 vCPU and 1 GiB RAM.
This is an untested starting configuration.

The worker uses PostgreSQL queues and existing NAT gateways.
No separate SQS queue, Redis instance, or additional NAT gateway
is included in this design.

Provider revocation does not create an additional worker task
for each logout. Immediate application attempts and worker
attempts share the same durable claim mechanism.

Additional database, network, logging, and secret/key access
are included in provisional usage allowances.

## Preliminary Monthly Cost

Estimate basis:

- Region: us-east-1.
- Currency: USD.
- Runtime: 730 hours per month.
- On-Demand Linux/x86 Fargate.
- Small traffic volumes.
- No Free Tier or credit deductions.
- Existing Task 2.5 infrastructure assumptions retained.
- Shared-worker compute and SES sending added explicitly.

These figures are planning estimates, not a complete AWS Pricing
Calculator quote or a billing forecast.

The lab column shows the cost of leaving the smaller deployment
running for a full month. Intermittent use can reduce some charges,
but reductions must be calculated per resource.

## Deployment Sizes

| Component | Smaller lab | Resilient target |
|---|---|---|
| Application tasks | 1 | 2 across AZs |
| Shared background-worker tasks | 1 | 1, eligible for either AZ |
| Initial size per task | 0.25 vCPU and 1 GiB RAM | Same initially |
| Application Load Balancer | 1 across two AZs | 1 across two AZs |
| Zonal NAT gateways | 1 | 2 |
| PostgreSQL deployment | Single-AZ | Multi-AZ primary/standby |

The lab's application and worker should use the subnet associated
with its single NAT gateway. Any alternative cross-AZ routing
requires additional transfer-cost and resilience review.

One worker is a desired deployment count. Claim handling must
remain correct during temporary overlap caused by replacement.

## Monthly Estimate

| Cost item | Lab USD/month | Target USD/month |
|---|---:|---:|
| Fargate application compute | 7.21 | 14.42 |
| Shared background-worker compute | 7.21 | 7.21 |
| ALB base charge | 16.43 | 16.43 |
| ALB capacity allowance | 2.92 | 5.84 |
| NAT gateway hourly charges | 32.85 | 65.70 |
| NAT processing allowance | 0.45 | 0.90 |
| Public IPv4 allowance | 10.95 | 14.60 |
| One Route 53 hosted zone | 0.50 | 0.50 |
| SES outbound sending allowance | 0.10 | 0.10 |
| Subtotal of listed items | 78.62 | 125.70 |
| RDS compute/storage allowance | 20-35 | 40-70 |
| Other supporting-service allowance | 10-20 | 10-25 |
| Total using provisional allowances | 108.62-133.62 | 175.70-220.70 |
| Rounded planning envelope | 110-135 | 175-225 |

Totals use rounded line items.
The planning envelope is not a spending cap.

## Compute Calculation

Planning rates:

- Fargate CPU: approximately 0.04048 USD/vCPU-hour.
- Fargate memory: approximately 0.004445 USD/GiB-hour.

For one application or worker task:

```text
730 × ((0.25 × 0.04048) + (1 × 0.004445))
= approximately 7.21 USD/month
```

The application compute row counts one task in the lab and two
in the resilient target.

The worker compute row counts one additional task in each
configuration. Do not count its compute again inside the
supporting-service allowance.

This calculation excludes extra ephemeral storage beyond the
included allocation and temporary deployment overlap.

## Network Calculation Assumptions

- ALB: 0.0225 USD/hour plus 0.008 USD/LCU-hour.
- Average ALB usage: 0.5 LCU for lab and 1 LCU for target.
- Zonal NAT: 0.045 USD/hour and 0.045 USD/GB processed.
- Total NAT traffic: 10 GB/month for lab and 20 GB/month for target.
- Public IPv4: 0.005 USD/address-hour.
- Address count: 3 for lab and 4 for target.
- IPv4 count assumes two ALB addresses plus one per NAT gateway.

NAT traffic allowances cover application and worker traffic
together, including image pulls and external API connections.

Internet data transfer and cross-AZ traffic are separate from
NAT processing charges. Small amounts are covered only by the
provisional supporting-service allowance.

ALB scaling, additional addresses, increased traffic, or different
routing can increase these costs.

Confirm the retained network assumptions in AWS Pricing Calculator
before deployment.

## SES Sending Assumptions

Use SES à la carte outbound sending for this initial estimate.

- Planning volume: 1,000 recipient deliveries per month.
- Base sending rate: 0.10 USD per 1,000 recipient deliveries.
- Estimated base sending charge: 0.10 USD/month.
- Sending volume includes retries that result in additional sends.
- No email attachments are planned.
- Resources remain in private S3 and are accessed through the app.
- No dedicated IPs or optional deliverability plan is included.

The 1,000-delivery allowance is a planning assumption, not a
measured booking volume or SES sending quota.

Additional email-data, monitoring, and supporting-service costs
must be included where applicable.

Cognito-managed authentication email is not counted as application
reminders. Review its delivery configuration and any separately
billable usage in the final estimate.

SES sandbox restrictions and production sending access require
verification before real-user delivery.

## Database, Backups, and Supporting Services

RDS and supporting-service figures are provisional allowances,
not verified instance quotes.

Finalize:

- Exact PostgreSQL instance class.
- Single-AZ versus Multi-AZ configuration.
- Allocated storage and performance settings.
- Seven-day automated backup retention.
- Retained manual and final snapshots.
- Temporary restored databases during recovery exercises.
- Cross-AZ and internet data transfer.

Other supporting services include allowances for:

- CloudWatch logs, metrics, alarms, and synthetic monitoring.
- ECR image storage and associated requests.
- Private S3 objects, requests, and retained noncurrent versions.
- Secrets Manager and encryption-key storage and API requests.
- Cognito usage under the selected feature tier.
- Route 53 queries and supporting operational traffic.
- Backup and snapshot storage where separately charged.

Shared-worker compute and SES base sending are separate rows
and must not be included again in this allowance.

A recovery exercise can temporarily increase database and storage
costs. The monthly envelope does not guarantee coverage of a
full restore exercise.

## Exclusions

- Domain registration, tax, and paid support.
- WAF and malware-scanning services.
- SES dedicated IPs and optional paid deliverability plans.
- Additional interface VPC endpoints.
- Cross-Region or cross-account disaster recovery.
- Unusual traffic, extra capacity, or additional public IPs.
- Costs exceeding provisional storage and usage allowances.
- Extended deployment overlap or repeated recovery exercises.

## Cost Controls

- Prefer local Docker development between cloud exercises.
- Use a local email sink for routine development.
- Deploy AWS resources for planned integration sessions.
- Document reduced resilience in the lab configuration.
- Configure budget notifications at 50%, 80%, and 100%.
- Treat notifications as alerts, not spending caps.
- Set log retention and storage lifecycle rules.
- Bound reminder and revocation retry attempts.
- Monitor worker utilization and queue delay before increasing size.
- Remove temporary recovery resources after recording evidence.
- Verify remaining billable resources after cleanup.
- Do not assume stopping app and worker tasks stops ALB,
  NAT, IPv4, database storage, or snapshot charges.

## Pricing References

Recheck rates and selected configurations before deployment.

- [Fargate pricing](https://aws.amazon.com/fargate/pricing/)
- [Load Balancing pricing](https://aws.amazon.com/elasticloadbalancing/pricing/)
- [VPC pricing](https://aws.amazon.com/vpc/pricing/)
- [RDS PostgreSQL pricing](https://aws.amazon.com/rds/postgresql/pricing/)
- [SES pricing](https://aws.amazon.com/ses/pricing/)
- [Route 53 pricing](https://aws.amazon.com/route53/pricing/)
- [AWS Pricing Calculator](https://calculator.aws/)

## Related Designs

- [Target Architecture](target-architecture.md)
- [Reminder Processing](reminder-processing.md)
- [Authentication Design](../security/auth-design.md)
- [Backup and Recovery](../operations/backup-recovery.md)

## Pending Validation

- Produce a calculator estimate for exact database configurations.
- Replace supporting-service allowances with usage-based estimates.
- Confirm the selected Cognito and SES pricing configuration.
- Verify initial application and worker sizing against the workload.
- Measure reminder queue delay and revocation completion.
- Run load, availability, and recovery tests.
- Compare actual bills with the estimate after deployment.

## Verification Status

No performance benchmark, availability result, recovery result,
or measured monthly bill is claimed by this document.