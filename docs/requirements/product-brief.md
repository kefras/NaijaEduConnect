The Booking Platform will help learners find tutors, book individual sessions, receive reminders, and access shared learning resources. Tutors will manage their availability and session resources, while administrators will oversee accounts and platform activity.
User RolesRoleMain capabilitiesStudent / LearnerManage their profile, browse tutors and available slots, book or cancel their own future sessions, and access resources shared for their bookings.Tutor / ProviderManage their tutor profile and future availability, view bookings for their sessions, and upload resources for those sessions.AdminManage user accounts and role assignments, review bookings, and resolve reported issues.
Core User Flows
1. Sign up: A user registers, verifies their email, and signs in; ordinary registration cannot grant admin access.
2. Browse availability: A learner selects a tutor and views future slots with clearly labelled dates and time zones.
3. Book a session: A learner selects a slot and receives confirmation if the system successfully reserves it, or a clear message if it is unavailable.
4. Get a reminder: The system schedules an email reminder for a confirmed session and suppresses it if the booking is cancelled.
5. Upload/share a resource: A tutor attaches a learning resource to a booked session, and authorized participants can access it.
6. View a dashboard: Each user sees information and actions appropriate to their role and ownership.
Functional Requirements
• Support registration, sign-in, sign-out, and password recovery.
• Allow tutors to create and manage their own future slots without overlapping their availability.
• Allow learners to browse tutors and book future available slots.
• Prevent more than one active booking for the same slot, including simultaneous requests.
• Allow learners to cancel their own future bookings and make those slots available again.
• Schedule email reminders and record delivery outcomes.
• Support resource uploads and restrict access to authorized session participants.
• Provide learner, tutor, and admin dashboard views.
Non-Functional Requirements
• Security: Enforce identity, role, and ownership checks on protected backend operations and use HTTPS for deployed traffic.
• Performance: Initially target 95% of availability and booking API responses within one second during a test with 20 concurrent users, excluding file transfers and email delivery.
• Availability: Initially target 99.5% monthly service availability, with the measurement method defined during architecture planning.
• Data integrity: Preserve confirmed bookings across application restarts and enforce the rule against double-booking in the database.
• Usability: Support mobile and desktop screens, clearly display session time zones, and provide understandable error messages.
Initial Scope
The first version will support individual sessions, cancellation before a session starts, and email reminders. Payments, group sessions, built-in video calls, and AI matching are outside the initial scope. Performance and availability figures are proposed targets, not measured results.