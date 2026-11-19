# Backup and Recovery Design

Status: Selected initial design; configuration and recovery
testing have not been completed.

## Recovery Objectives

| Objective | Proposed target |
|---|---|
| Recovery time objective | Restore core service within 2 hours |
| Database recovery point objective | At most 15 minutes of committed database data lost in the defined infrastructure-loss scenario |

Measure recovery time from the start of service disruption
until verified core service is available again. Include detection,
decision-making, restoration, validation, and application cutover.

These targets apply to the resilient deployment.
The smaller lab does not claim equivalent availability or recovery.

## Covered Scenarios

- Database instance loss within the selected AWS Region.
- Accidental database changes detected within backup retention.
- Accidental deletion or overwrite of resource objects whose
  retained S3 versions remain available.

For infrastructure loss, use the latest suitable recovery point.

For logical corruption, choose a known-good point before the
corruption. This may lose more than 15 minutes of legitimate
changes and requires explicit reconciliation.

## Exclusions and Limits

The initial design does not provide cross-Region or cross-account
disaster recovery.

It does not guarantee recovery after:

- Loss of the AWS account or Region.
- Destruction of required encryption keys.
- Permanent deletion of all relevant backups or object versions.
- Discovery of corruption after retention has expired.

Database restoration and S3 version recovery are separate
operations. They do not form one atomic application backup.

Cognito account recovery is outside this database runbook.
Database backups do not contain Cognito passwords or MFA settings.

Multi-AZ failover improves availability but does not replace backups.

## RDS Backup Policy

- Explicitly configure 7 days of automated backup retention.
- Enable automated backups and point-in-time recovery.
- Encrypt the database and its backups.
- Preserve access to required encryption keys.
- Select a daily backup window separate from maintenance.
- Monitor backup failures and LatestRestorableTime.
- Alert if LatestRestorableTime falls more than 10 minutes behind
  current time during normal operation.
- Investigate immediately if recovery-point lag exceeds 15 minutes.
- Enable deletion protection for the resilient database.
- Require a final snapshot before planned database deletion.
- Retain automated backups when deleting the database.
- Take a manual snapshot before a high-risk schema migration.

Keep pre-migration and final snapshots for at least 7 days.
Delete them only after confirming that recovery is no longer
required and another usable recovery point exists.

Manual snapshot cleanup is an explicit operational task.
Snapshot storage may remain billable after database deletion.

A snapshot alone does not establish the 15-minute RPO.
Point-in-time recovery depends on usable automated backups
and transaction logs.

## S3 Resource Protection

- Enable versioning on the private resource bucket.
- Use unique object keys for uploaded resources.
- Keep the bucket private and block public access.
- Retain noncurrent object versions for 30 days.
- Do not automatically expire current resource objects.
- Restrict permanent version deletion to a controlled operator role.
- Application resource deletion must not permanently delete versions.
- Preserve required encryption-key access.
- Include retained versions in storage cost estimates.

S3 versioning provides a recovery window, not an independent
backup against account compromise or permanent version deletion.

Before restoring a resource, identify the required key and
retained object version. Validate it against the recovered
database metadata and the incident timeline.

Do not restore deleted resources indiscriminately or make
recovered files publicly accessible.

## Configuration and Deployment Recovery

Keep application code, migrations, infrastructure definitions,
and operating procedures in Git.

Before the first cloud deployment:

- Configure a remote Git repository and push the required branches.
- Preserve the application image digest for each release.
- Retain deployable images needed for rollback.
- Document secret names and configuration references.
- Preserve access to encryption keys and required secrets.

Never commit secret values, provider tokens, database credentials,
or Terraform state containing sensitive values.

Database recovery requires compatible application code and schema.
Do not blindly apply the newest migrations to a recovered database.

## Recovery Procedure

### 1. Contain the Incident

Record the incident start time, symptoms, affected resources,
and suspected cause.

Place the application in maintenance mode or otherwise block
writes. Stop background processing.

Fence the original application tasks and workers so they cannot
continue writing or sending email during recovery and cutover.

Preserve the damaged database and relevant logs when possible.
Do not overwrite the only available evidence.

### 2. Select a Recovery Point

Identify the original database, available backups, retention
window, and LatestRestorableTime.

Choose the latest suitable time for infrastructure loss or a
known-good time before logical corruption.

Record the selected recovery timestamp and expected data loss.
Do not claim the 15-minute RPO if the selected point is older.

### 3. Restore into Isolation

Restore to a new RDS database instance with a distinct identifier.

Explicitly verify:

- Correct VPC and isolated database subnet group.
- Public accessibility disabled.
- Approved security groups.
- Encryption and required key access.
- Compatible PostgreSQL version and parameter configuration.
- Required Multi-AZ configuration for the resilient deployment.
- Backup retention on the restored instance.
- Database TLS certificate verification.

Do not assume restore defaults reproduce the target architecture.

Allow only controlled validation access initially.
Keep public application traffic and background workers disconnected.

### 4. Validate Data and Resources

Check:

- Schema version and compatible application release.
- Users, roles, account status, and identity mappings.
- Booking history and reservation constraints.
- Representative row counts and known test records.
- Resource metadata and corresponding private S3 objects.
- Available object versions for missing or overwritten files.

Recover individual S3 versions only after review.
Document any files or database changes that cannot be recovered.

### 5. Invalidate Restored Authentication State

A restored database may contain sessions that were logged out
or revoked after the selected recovery point.

Before accepting application traffic:

- Revoke every restored application session.
- Require a new managed-login flow.
- Clear retained provider-token bundles from restored sessions.
- Clear encrypted refresh-token payloads from restored jobs.
- Mark unfinished restored revocation jobs failed with a sanitized
  recovery reason and clear their claim fields.
- Do not automatically replay restored provider-revocation jobs.

Historical database recovery can also roll back account
disablements or role changes. Reconcile known security changes
against trusted incident records before reopening access.

Requiring login alone does not correct restored permissions.

### 6. Reconcile Background Work

A recovered database can contain notification records from
before an email was already accepted by SES.

Keep the worker stopped while reviewing outstanding work.

- Cancel reminders for cancelled bookings or sessions already started.
- Review pending and processing notifications for uncertain outcomes.
- Do not assume old claim state proves an email was never sent.
- Document possible duplicates before resuming eligible reminders.

Provider-revocation jobs are not replayed automatically after
restoration. Local restored sessions remain revoked.

### 7. Cut Over the Application

Update the controlled database connection configuration to the
validated restored endpoint.

Deploy the compatible application release and recycle connection
pools so tasks use the new endpoint.

Verify:

- Health checks.
- Managed login and new session creation.
- Current roles and ownership checks.
- Availability browsing.
- A controlled booking and cancellation.
- Private resource access.
- Logout and durable job creation.

Reopen traffic gradually.
Resume the worker only after background-work reconciliation.

Keep the original environment fenced to prevent split writes.

### 8. Record Results

Record:

- Service disruption start time.
- Recovery point selected.
- Database restore start and completion times.
- Validation and cutover completion times.
- Time verified core service became available.
- Measured recovery duration.
- Measured or estimated database data loss.
- Missing resources, uncertain work, and manual reconciliation.
- Additional recovery costs.

If recovery exceeds 2 hours or database loss exceeds 15 minutes
in the defined infrastructure-loss scenario, record a target miss
and corrective actions.

## Recovery Exercise

Perform an isolated restore exercise after initial deployment
and before claiming the recovery objectives have been achieved.

Repeat quarterly while the resilient service is operated and
after material changes to database size, encryption, deployment,
or recovery procedures.

Use synthetic records with known commit times to measure data loss.

The exercise must verify:

1. A usable recovery point exists.
2. The restored database remains private.
3. Required keys and secrets are accessible.
4. Application code matches the restored schema.
5. Restored sessions cannot regain access.
6. Known permission changes are reconciled.
7. Background work does not replay blindly.
8. Representative resource objects can be recovered.
9. Recovery duration and data loss are measured.
10. Temporary resources are removed after evidence is recorded.

Test notification handling with an email sink or controlled
test recipients. Do not send production reminders from a drill.

## Lab Cleanup

Restore exercises create additional billable resources.

After validation:

- Record evidence and measured results.
- Remove temporary application tasks and restored databases.
- Remove temporary snapshots only when no longer required.
- Check for retained snapshots, backups, logs, and object versions.
- Confirm the original application's configuration is unchanged.

Do not delete the only usable backup to reduce costs.

## Design References

- [Target Architecture](../architecture/target-architecture.md)
- [Targets and Cost](../architecture/targets-and-cost.md)
- [Authentication Design](../security/auth-design.md)
- [Data Model](../data-model/erd.md)
- [Reminder Processing](../architecture/reminder-processing.md)

## Verification Status

This document defines intended procedures.

No backup configuration, restore exercise, RTO measurement,
or RPO measurement has been completed.