import { Router } from "express";
import { getAuditLogsController } from "../controllers/audit.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

// GET /api/audit-logs - Admin and Manager only (NFR-5)
router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  getAuditLogsController
);

export default router;
