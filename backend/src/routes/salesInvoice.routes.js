import { Router } from "express";
import {
  downloadSalesInvoicePdfController,
  getSalesInvoiceController,
  listSalesInvoicesController,
  voidSalesInvoiceController,
} from "../controllers/salesInvoice.controller.js";
import {
  listCustomerPaymentsController,
  recordCustomerPaymentController,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  listSalesInvoicesController
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  getSalesInvoiceController
);

router.get(
  "/:id/pdf",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  downloadSalesInvoicePdfController
);

router.post(
  "/:id/void",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  voidSalesInvoiceController
);

router.get(
  "/:id/payments",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  listCustomerPaymentsController
);

router.post(
  "/:id/payments",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  recordCustomerPaymentController
);

export default router;
