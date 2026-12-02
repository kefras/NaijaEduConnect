
import { prisma } from "../src/config/prisma.js";

const ids = {
  activeTutor: "11111111-1111-4111-8111-111111111111",
  disabledTutor: "22222222-2222-4222-8222-222222222222",
  learner: "33333333-3333-4333-8333-333333333333",
  activeProfile: "44444444-4444-4444-8444-444444444444",
  disabledProfile: "55555555-5555-4555-8555-555555555555",
  availableSlot: "66666666-6666-4666-8666-666666666666",
  reservedSlot: "77777777-7777-4777-8777-777777777777",
  unpublishedSlot: "88888888-8888-4888-8888-888888888888",
  disabledTutorSlot: "99999999-9999-4999-8999-999999999999",
  booking: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
};

async function seed() {
  const tutorRole = await prisma.role.upsert({
    where: { name: "tutor" },
    update: {},
    create: { name: "tutor" },
  });

  const learnerRole = await prisma.role.upsert({
    where: { name: "learner" },
    update: {},
    create: { name: "learner" },
  });

  const activeTutor = await prisma.user.upsert({
    where: { email: "active-tutor@example.test" },
    update: { accountStatus: "active", roleId: tutorRole.id },
    create: {
      id: ids.activeTutor,
      roleId: tutorRole.id,
      email: "active-tutor@example.test",
      fullName: "Test Active Tutor",
      authIssuer: "https://seed.booking-platform.local",
      authSubject: "active-tutor",
      accountStatus: "active",
    },
  });

  const disabledTutor = await prisma.user.upsert({
    where: { email: "disabled-tutor@example.test" },
    update: { accountStatus: "disabled", roleId: tutorRole.id },
    create: {
      id: ids.disabledTutor,
      roleId: tutorRole.id,
      email: "disabled-tutor@example.test",
      fullName: "Test Disabled Tutor",
      authIssuer: "https://seed.booking-platform.local",
      authSubject: "disabled-tutor",
      accountStatus: "disabled",
    },
  });

  const learner = await prisma.user.upsert({
    where: { email: "test-learner@example.test" },
    update: { roleId: learnerRole.id },
    create: {
      id: ids.learner,
      roleId: learnerRole.id,
      email: "test-learner@example.test",
      fullName: "Test Learner",
      authIssuer: "https://seed.booking-platform.local",
      authSubject: "test-learner",
    },
  });

  const activeProfile = await prisma.tutorProfile.upsert({
    where: { userId: activeTutor.id },
    update: {
      headline: "Test Mathematics Tutor",
      bio: "Development test profile",
      subject: "Mathematics",
    },
    create: {
      id: ids.activeProfile,
      userId: activeTutor.id,
      headline: "Test Mathematics Tutor",
      bio: "Development test profile",
      subject: "Mathematics",
    },
  });

  const disabledProfile = await prisma.tutorProfile.upsert({
    where: { userId: disabledTutor.id },
    update: {
      headline: "Test Physics Tutor",
      bio: "Development test profile",
      subject: "Physics",
    },
    create: {
      id: ids.disabledProfile,
      userId: disabledTutor.id,
      headline: "Test Physics Tutor",
      bio: "Development test profile",
      subject: "Physics",
    },
  });

  const slots = [
    {
      id: ids.availableSlot,
      tutorProfileId: activeProfile.id,
      startsAt: new Date("2026-12-10T09:00:00Z"),
      endsAt: new Date("2026-12-10T10:00:00Z"),
      isPublished: true,
    },
    {
      id: ids.reservedSlot,
      tutorProfileId: activeProfile.id,
      startsAt: new Date("2026-12-10T11:00:00Z"),
      endsAt: new Date("2026-12-10T12:00:00Z"),
      isPublished: true,
    },
    {
      id: ids.unpublishedSlot,
      tutorProfileId: activeProfile.id,
      startsAt: new Date("2026-12-10T13:00:00Z"),
      endsAt: new Date("2026-12-10T14:00:00Z"),
      isPublished: false,
    },
    {
      id: ids.disabledTutorSlot,
      tutorProfileId: disabledProfile.id,
      startsAt: new Date("2026-12-10T15:00:00Z"),
      endsAt: new Date("2026-12-10T16:00:00Z"),
      isPublished: true,
    },
  ];

  for (const slot of slots) {
    await prisma.slot.upsert({
      where: { id: slot.id },
      update: slot,
      create: slot,
    });
  }

  await prisma.booking.upsert({
    where: { id: ids.booking },
    update: {
      slotId: ids.reservedSlot,
      learnerId: learner.id,
      status: "confirmed",
      cancelledAt: null,
    },
    create: {
      id: ids.booking,
      slotId: ids.reservedSlot,
      learnerId: learner.id,
      status: "confirmed",
    },
  });

  console.log("Availability test data seeded successfully.");
  console.log("Active tutor profile:", activeProfile.id);
  console.log("Available slot:", ids.availableSlot);
  console.log("Reserved slot:", ids.reservedSlot);
  console.log("Unpublished slot:", ids.unpublishedSlot);
  console.log("Disabled tutor slot:", ids.disabledTutorSlot);
}

seed()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
