import { prisma } from "../src/config/prisma.js";

try {
  const result = await prisma.$queryRaw`
    SELECT current_user, current_database()
  `;

  console.log("Prisma connected successfully:", result[0]);
} catch (error) {
  console.error("Prisma connection failed:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
