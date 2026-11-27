
import { Router } from "express";
import { prisma } from "../config/prisma.js";

const router = Router();

router.get("/", async (req, res) => {
  let databaseStatus = "ok";

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    databaseStatus = "unavailable";

    req.log.error(
      { err: error },
      "Database health check failed"
    );
  }

  const isHealthy = databaseStatus === "ok";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    services: {
      api: "ok",
      database: databaseStatus,
    },
    timestamp: new Date().toISOString(),
  });
});

export default router;
