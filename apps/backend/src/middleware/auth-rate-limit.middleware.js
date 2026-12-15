
import { rateLimit } from "express-rate-limit";

function createAuthRateLimiter(maxRequests) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,

    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many authentication requests. Please try again later.",
          request_id: String(req.id),
        },
      });
    },
  });
}

// Limit login initiation requests.
export const loginRateLimiter = createAuthRateLimiter(10);

// Allow a slightly higher limit for OIDC callback retries.
export const callbackRateLimiter = createAuthRateLimiter(20);
