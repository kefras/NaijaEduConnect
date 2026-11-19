# Non-Functional Targets and Cost Estimate

Status: Planning assumptions; measurements and detailed pricing
validation remain pending.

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
| Recovery point objective | At most 15 minutes of committed database data lost in the defined recovery scenario |

The availability and recovery targets apply to the resilient
deployment. An intermittently deployed lab does not claim the
same continuous availability.

A 99.5% time-based availability target allows 216 minutes of
unavailability in 30 days. This is an error budget, not a guarantee.

Recovery targets require suitable backup configuration,
documented procedures, and successful recovery exercises.

## Measurement Plan

Run the normal load test for 15 minutes after warm-up.

Request mix:
- 70% availability browsing.
- 20% booking-list requests.
- 10% booking creation using distinct available slots.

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

## Preliminary Monthly Cost

Estimate basis:
- Region: us-east-1.
- Currency: USD.
- Runtime: 730 hours per month.
- On-Demand Linux/x86 Fargate.
- Small traffic volumes.
- No Free Tier or credit deductions.

These figures are the preliminary Task 2.5 planning baseline,
not a fresh calculator quote or a billing forecast.

| Component | Smaller lab | Resilient target |
|---|---|---|
| Fargate tasks | 1 | 2 across AZs |
| Task size | 0.25 vCPU and 1 GiB RAM | Same initially |
| Application Load Balancer | 1 across two AZs | 1 across two AZs |
| Zonal NAT gateways | 1 | 2 |
| PostgreSQL deployment | Single-AZ | Multi-AZ primary/standby |

| Cost item | Lab USD/month | Target USD/month |
|---|---:|---:|
| Fargate application compute | 7.21 | 14.42 |
| ALB base charge | 16.43 | 16.43 |
| ALB capacity allowance | 2.92 | 5.84 |
| NAT gateway hourly charges | 32.85 | 65.70 |
| NAT processing allowance | 0.45 | 0.90 |
| Public IPv4 allowance | 10.95 | 14.60 |
| One Route 53 hosted zone | 0.50 | 0.50 |
| Subtotal | 71.31 | 118.39 |
| RDS compute/storage allowance | 20-35 | 40-70 |
| Supporting-service allowance | 10-20 | 10-25 |
| Rounded planning estimate | 105-130 | 170-220 |

Calculation assumptions:
- Fargate: approximately 0.04048 USD/vCPU-hour and
  0.004445 USD/GiB-hour.
- ALB: 0.0225 USD/hour plus 0.008 USD/LCU-hour.
- Average ALB usage: 0.5 LCU for lab and 1 LCU for target.
- Zonal NAT: 0.045 USD/hour and 0.045 USD/GB processed.
- NAT traffic: 10 GB/month for lab and 20 GB/month for target.
- Public IPv4: 0.005 USD/address-hour.
- Address count: 3 for lab and 4 for target.

RDS and supporting-service figures are provisional allowances,
not verified instance quotes. Finalize exact instance classes,
storage, backup retention, and usage in AWS Pricing Calculator.

Supporting services include small allowances for logs, images,
files, secrets, authentication, reminders, backups, and transfer.

Excluded:
- Domain registration, tax, and paid support.
- WAF and malware-scanning services.
- Unusual traffic, extra capacity, or additional public IPs.
- Costs exceeding the provisional usage allowances.

## Cost Controls

- Prefer local Docker development between cloud exercises.
- Deploy AWS resources for planned integration sessions.
- Document reduced resilience in the lab configuration.
- Configure budget notifications at 50%, 80%, and 100%.
- Treat notifications as alerts, not spending caps.
- Set log retention and storage lifecycle rules.
- Verify remaining billable resources after cleanup.
- Do not assume stopping app tasks stops ALB or NAT charges.

## Pricing References

- https://aws.amazon.com/fargate/pricing/
- https://aws.amazon.com/elasticloadbalancing/pricing/
- https://aws.amazon.com/vpc/pricing/
- https://aws.amazon.com/rds/postgresql/pricing/
- https://aws.amazon.com/route53/pricing/
- https://calculator.aws/

## Pending Validation

- Produce a calculator estimate for exact database configurations.
- Finalize reminder architecture and its cost.
- Verify that initial task sizing meets the workload.
- Run load, availability, and recovery tests.
- Compare actual bills with the estimate after deployment.