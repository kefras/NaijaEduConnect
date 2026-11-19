# ADR-003 — PostgreSQL Database

Context: Users, slots, bookings, files, and reminders have
structured relationships, and concurrent reservations must not
double-book a slot.

Decision: Use RDS PostgreSQL with foreign keys, transactions,
and a partial unique index for confirmed/completed reservations;
use isolated subnets and Multi-AZ for the resilient target.

Alternatives considered: DynamoDB with conditional writes,
MySQL with an alternative reservation constraint design,
and self-managed PostgreSQL.

Consequences: PostgreSQL supports relational queries and strong
integrity rules, but requires migrations, connection management,
index tuning, backup verification, and recovery testing; Multi-AZ
adds cost, and reduced lab resilience must be documented.