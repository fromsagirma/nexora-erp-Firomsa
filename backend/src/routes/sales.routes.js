import { Router } from "express";
import {
  cancelSalesOrderController,
  confirmSalesOrderController,
  createSalesOrderController,
  fulfillSalesOrderController,
  getSalesOrderController,
  listSalesOrdersController,
  updateSalesOrderController,
} from "../controllers/sales.controller.js";
import { createSalesInvoiceFromOrderController } from "../controllers/salesInvoice.controller.js";
import { reverseCustomerPaymentController } from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/orders",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  listSalesOrdersController
);

router.get(
  "/orders/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getSalesOrderController
);

router.post(
  "/orders",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  createSalesOrderController
);

router.put(
  "/orders/:id",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  updateSalesOrderController
);

router.post(
  "/orders/:id/confirm",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  confirmSalesOrderController
);

router.post(
  "/orders/:id/cancel",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  cancelSalesOrderController
);

router.post(
  "/orders/:id/fulfill",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  fulfillSalesOrderController
);

router.post(
  "/orders/:orderId/invoice",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  createSalesInvoiceFromOrderController
);

router.post(
  "/payments/:id/reverse",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  reverseCustomerPaymentController
);

export default router;
