# Booking Retry and Reconciliation Design

Status: Selected initial behaviour; implementation and testing pending.

## Problem

A booking may commit successfully while its response is lost.
The learner must be able to discover the result without
creating an unintended additional reservation.

## Initial Decision

Use database uniqueness to prevent conflicting reservations,
and reconcile uncertain outcomes through the authenticated
learner's booking list.

Idempotency-key replay is deferred. The API must not describe
POST /bookings as idempotent.

## Normal Booking

1. The frontend submits POST /bookings with slot_id.
2. The backend derives learner identity from the session.
3. The backend validates eligibility and attempts the booking
   within a transaction.
4. Success returns 201 Created with the booking.
5. An unavailable slot returns 409 Conflict.

The partial unique index remains the final protection against
multiple confirmed/completed reservations for one slot.

## Uncertain Outcome

A timeout, connection loss, or server error does not prove
that the booking failed.

The frontend must:
1. Show that the booking outcome is being checked.
2. Fetch the learner's confirmed bookings.
3. Follow pagination and look for the requested slot_id.
4. If a matching booking exists, display its confirmation.
5. If no match is found, allow a deliberate retry rather
   than retrying indefinitely.

A missing match immediately after a timeout is not proof
that the original request cannot still complete.

## Conflict After Retry

If a retry returns 409:
- Recheck the learner's confirmed bookings.
- If the learner owns the reservation, show that booking.
- Otherwise explain that the slot is unavailable.
- Do not reveal the other learner's identity.

Repeated retries remain subject to rate limits.

## Concurrency and Cancellation

- Coordinate booking creation with slot changes.
- Preserve cancelled bookings as history.
- Only confirmed bookings count as current reservations
  when reconciling a future booking attempt.
- Cancellation and reminder changes must commit atomically.
- Do not automatically submit booking retries after the
  learner has abandoned or cancelled the action.

## Limitations

Reconciliation requires additional reads and pagination.
It does not replay the original HTTP response or distinguish
every historical user intent.

If reliable automatic retries become necessary, introduce
an idempotency-key contract with persistent key ownership,
request fingerprints, atomic result storage, retention,
and concurrent-request handling.

## Acceptance Checks

- Concurrent requests cannot create two reservations.
- A lost success response can be reconciled to its booking.
- A conflicting reservation does not reveal another user.
- Transient failures are not presented as definite failures.
- Cancelled historical bookings do not appear as confirmation
  of a new booking attempt.