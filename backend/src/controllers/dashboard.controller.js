import { PERMISSIONS } from "../config/permissions.js";
import { getDashboardSummary } from "../services/dashboard.service.js";

export async function getDashboardSummaryController(req, res, next) {
  try {
    const permissions = Array.isArray(req.user?.permissions)
      ? req.user.permissions
      : [];
    const includePurchasingMetrics = permissions.includes(
      PERMISSIONS.DASHBOARD_PURCHASING_VIEW
    );
    const data = await getDashboardSummary({ includePurchasingMetrics });
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}
