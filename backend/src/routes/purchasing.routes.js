import { Router } from "express";
import {
  createPurchaseOrderController,
  createPurchaseReceiptController,
  getPurchaseOrderController,
  listPurchaseOrdersController,
  listPurchaseReceiptsController,
  updatePurchaseOrderStatusController,
} from "../controllers/purchasing.controller.js";
import { reverseSupplierPaymentController } from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/orders",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  listPurchaseOrdersController
);

router.get(
  "/orders/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  getPurchaseOrderController
);

router.post(
  "/orders",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  createPurchaseOrderController
);

router.patch(
  "/orders/:id/status",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  updatePurchaseOrderStatusController
);

router.get(
  "/receipts",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  listPurchaseReceiptsController
);

router.post(
  "/receipts",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  createPurchaseReceiptController
);

router.post(
  "/payments/:id/reverse",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  reverseSupplierPaymentController
);

export default router;
