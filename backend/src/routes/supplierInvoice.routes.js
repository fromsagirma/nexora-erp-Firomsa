import { Router } from "express";
import {
  getSupplierInvoiceController,
  listSupplierInvoicesController,
  recordSupplierInvoiceController,
  reviewSupplierInvoiceController,
  voidSupplierInvoiceController,
} from "../controllers/supplierInvoice.controller.js";
import {
  listSupplierPaymentsController,
  recordSupplierPaymentController,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  listSupplierInvoicesController
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  getSupplierInvoiceController
);

router.post(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  recordSupplierInvoiceController
);

router.post(
  "/:id/review",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  reviewSupplierInvoiceController
);

router.post(
  "/:id/void",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  voidSupplierInvoiceController
);

router.get(
  "/:id/payments",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  listSupplierPaymentsController
);

router.post(
  "/:id/payments",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  recordSupplierPaymentController
);

export default router;
