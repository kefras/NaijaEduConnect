
import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";
import { listOwnAvailability } from "../services/slot.service.js";
import { parsePagination } from "../utils/validation.js";
import { createRequireRole } from "../middleware/role.middleware.js";

const router = Router();
const tutorOnly = createRequireRole({
  allowedRoles: ["tutor"],
});

// Protected: List the authenticated tutor's own availability slots.
router.get("/", requireAuth, tutorOnly, async (req, res) => {
  const { limit, offset } = parsePagination(req.query);

  const result = await listOwnAvailability({
    userId: req.auth.userId,
    limit,
    offset,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(result);
});

export default router;
