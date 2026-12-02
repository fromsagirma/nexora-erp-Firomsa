import { Router } from "express";
import { createPartnerController } from "../controllers/partner.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();
const controller = createPartnerController("supplier", "Supplier");

router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse", "Sales"),
  controller.list
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse", "Sales"),
  controller.getById
);

router.post(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  controller.create
);

router.put(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  controller.update
);

export default router;
