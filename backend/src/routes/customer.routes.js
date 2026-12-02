import { Router } from "express";
import { createPartnerController } from "../controllers/partner.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();
const controller = createPartnerController("customer", "Customer");

router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  controller.list
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  controller.getById
);

router.post(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  controller.create
);

router.put(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  controller.update
);

export default router;
