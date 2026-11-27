
import app, { logger } from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(env.port, () => {
  logger.info(
    { port: env.port },
    "Booking Platform API started successfully"
  );
});

// Handle unexpected server errors
server.on("error", (error) => {
  logger.error({ err: error }, "HTTP server failed to start");
  process.exit(1);
});

// Graceful shutdown
const shutdown = (signal) => {
  logger.info({ signal }, "Shutdown signal received");

  server.close(() => {
    logger.info("HTTP server closed successfully");
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
