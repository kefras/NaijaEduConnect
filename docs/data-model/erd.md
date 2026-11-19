Phase: Design and Architecture
Status: Proposed database design; implementation and testing are planned for Week 3.
Objective
Design the data structure supporting user accounts, tutor availability, session bookings, resource sharing, and reminders. The model identifies the required entities, fields, primary keys, foreign keys, and relationships, with database-level protection against double-booking.
Design Assumptions
• Each user has one role initially: learner, tutor, or admin.
• Each tutor can publish multiple individual session slots.
• Each booking connects one learner to one slot.
• Cancelled bookings remain in the database as history.
• A cancelled future slot can be booked again.
• Resources belong to a specific booking so that access remains associated with its participants.
• Authentication-related fields will be finalized after the authentication design tasks.
Entities and Their PurposesEntityTablePurposeRolerolesStores the supported user roles.UserusersStores account identity, contact details, and account status.TutorProfiletutor_profilesStores tutor-specific information and teaching subject.Availability / SlotslotsStores the session times offered by tutors.BookingbookingsRecords learners’ reservations and booking status.Resource / FileresourcesStores metadata for files shared for a booking.NotificationnotificationsTracks reminder scheduling, recipients, and delivery outcomes.
Keys and Data Types
• PK — Primary key: Uniquely identifies a record.
• FK — Foreign key: References a record in another table.
• UK — Unique key: Prevents duplicate values.
• UUID: Identifier used for records and their relationships.
• TIMESTAMPTZ: Stores a specific instant; session times are displayed in the user’s selected time zone.
• Fields are required unless described as nullable.
Entity-Relationship Diagram

erDiagram
    ROLES ||--o{ USERS : classifies
    USERS ||--o| TUTOR_PROFILES : has
    TUTOR_PROFILES ||--o{ SLOTS : offers
    USERS ||--o{ BOOKINGS : makes
    SLOTS ||--o{ BOOKINGS : has_history
    BOOKINGS ||--o{ RESOURCES : contains
    USERS ||--o{ RESOURCES : uploads
    BOOKINGS ||--o{ NOTIFICATIONS : generates
    USERS ||--o{ NOTIFICATIONS : receives

    ROLES {
        uuid id PK
        varchar name UK
    }

    USERS {
        uuid id PK
        uuid role_id FK
        varchar email UK
        varchar full_name
        varchar auth_subject UK "nullable pending auth design"
        varchar account_status
        varchar timezone
        timestamptz created_at
        timestamptz updated_at
    }

    TUTOR_PROFILES {
        uuid id PK
        uuid user_id FK,UK
        varchar headline
        text bio
        varchar subject
        timestamptz created_at
        timestamptz updated_at
    }

    SLOTS {
        uuid id PK
        uuid tutor_profile_id FK
        timestamptz starts_at
        timestamptz ends_at
        boolean is_published
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKINGS {
        uuid id PK
        uuid slot_id FK
        uuid learner_id FK
        varchar status
        timestamptz cancelled_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    RESOURCES {
        uuid id PK
        uuid booking_id FK
        uuid uploaded_by FK
        varchar title
        varchar storage_key UK
        varchar original_filename
        varchar content_type
        bigint size_bytes
        varchar upload_status
        timestamptz created_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid booking_id FK
        uuid recipient_id FK
        varchar type
        varchar channel
        varchar status
        timestamptz scheduled_at
        timestamptz sent_at "nullable"
        integer attempts
        text last_error "nullable"
        timestamptz created_at
    }
RelationshipsRelationshipCardinality and meaningRole → UserOne role can classify many users; each user has one role.User → TutorProfileA user can have zero or one tutor profile; each profile belongs to one user.TutorProfile → SlotA tutor profile can offer many slots; each slot belongs to one tutor profile.User → BookingA learner can make many bookings; each booking identifies one learner.Slot → BookingA slot can have multiple historical bookings, but no more than one confirmed or completed booking.Booking → ResourceA booking can have many resources; each resource belongs to one booking.User → ResourceEach resource identifies the user who uploaded it.Booking → NotificationA booking can generate multiple notifications.User → NotificationA user can receive many notifications; each notification has one recipient.
The tutor for a booking is found through Booking → Slot → TutorProfile → User, avoiding a duplicate tutor reference in the booking record.
Status ValuesFieldAllowed valuesroles.namelearner, tutor, adminusers.account_statusactive, disabledbookings.statusconfirmed, cancelled, completedresources.upload_statuspending, ready, failednotifications.statuspending, processing, sent, failed, cancellednotifications.channelemail initiallynotifications.typesession_reminder initially
These values will be enforced using database constraints or equivalent schema definitions.
Core Rule: Prevent Double-Booking
The database must prevent two confirmed bookings for the same slot, even when requests arrive simultaneously.
A simple unique constraint on bookings.slot_id would prevent rebooking after cancellation because the cancelled record remains. The proposed PostgreSQL design therefore uses a partial unique index:

CREATE UNIQUE INDEX uq_bookings_reserved_slot
ON bookings (slot_id)
WHERE status IN ('confirmed', 'completed');
Both slot_id and status must be non-null.
This rule preserves completed session history and allows cancelled bookings to remain without blocking a new reservation.SituationExpected resultFirst confirmed booking for a slotAllowedSecond confirmed booking for the same slotRejectedCancelled booking followed by a new confirmed bookingAllowed if other booking conditions are satisfiedTwo simultaneous booking requestsAt most one confirmed booking commits successfully
The backend will handle the specific booking constraint violation and return 409 Conflict. Availability checks improve the user experience, while the database constraint provides the final protection.
Additional Integrity and Access RulesRulePlanned enforcementA slot must end after it startsDatabase check: ends_at > starts_at.A tutor cannot offer overlapping slotsPostgreSQL time-range exclusion constraint, finalized during schema implementation.A user can have only one tutor profileUnique constraint on tutor_profiles.user_id.Email addresses must be uniqueConsistent email normalization followed by database uniqueness.Foreign-key references must existDatabase foreign-key constraints.Only eligible tutors can own tutor profilesBackend role validation.Only active learners can create learner bookingsBackend role and account-status checks.Only future, published slots can be bookedBackend validation coordinated with slot changes through transactions.Reserved slot times cannot be silently changedControlled backend workflow with transaction protection.Cancellation status and timestamp must agreeDatabase check requiring cancelled_at only when status is cancelled.File size must be positiveDatabase check: size_bytes > 0.Notification attempts cannot be negativeDatabase check: attempts >= 0.Resources must be accessible only to authorized usersBackend checks against the resource’s booking and participants.Cancelled bookings must not trigger remindersCancellation workflow and a final booking-status check before dispatch.Referenced booking history must be preservedRestrict hard deletion of referenced records.
Preventing overlapping tutor slots is separate from preventing multiple bookings for the same slot; both rules are required.
Resource Storage and Authentication Notes
Uploaded files will be stored in file or object storage. The database stores their metadata and storage keys rather than permanent public download links.
The proposed auth_subject field will connect a user to a managed identity provider if that model is selected. Password storage and identity mapping remain decisions for Tasks 1.5 and 1.6.
Dashboards do not require separate tables initially; their contents can be retrieved from existing users, slots, bookings, resources, and notifications.
Planned Validation in Week 3
1. Confirm that invalid foreign-key references are rejected.
2. Confirm that duplicate tutor profiles are rejected.
3. Confirm that slots with invalid or overlapping times are rejected.
4. Submit concurrent bookings and verify that only one succeeds.
5. Cancel a booking and verify that the future slot can be booked again.
6. Verify that a new learner cannot access a previous learner’s booking resources.
7. Verify that cancelled bookings do not generate new reminder dispatches.
These checks are planned and have not yet been executed.
Learning Outcome
This design separates account information, tutor availability, reservations, files, and reminders into related tables. Primary keys identify records, foreign keys connect them, and database constraints protect important rules independently of frontend behaviour. The ERD will guide the database migrations and backend implementation in Week 3.