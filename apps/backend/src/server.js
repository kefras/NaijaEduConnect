
import app, { logger } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";

const server = app.listen(env.port, () => {
  logger.info(
    { port: env.port },
    "Booking Platform API started successfully"
  );
});

// Handle unexpected server errors
server.on("error", (error) => {
  logger.error({ err: error }, "HTTP server failed to start");
  process.exitCode = 1;
});

// Graceful shutdown
let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  logger.info({ signal }, "Shutdown signal received");

  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, "HTTP server shutdown failed");
      process.exitCode = 1;
    } else {
      logger.info("HTTP server closed successfully");
    }

    try {
      await prisma.$disconnect();
      logger.info("Prisma database connection closed successfully");
    } catch (disconnectError) {
      logger.error(
        { err: disconnectError },
        "Prisma shutdown failed"
      );
      process.exitCode = 1;
    }
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
