import { Router } from "express";
import { getDashboardSummaryController } from "../controllers/dashboard.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/summary",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getDashboardSummaryController
);

export default router;
