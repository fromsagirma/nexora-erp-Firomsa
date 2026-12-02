import { getDashboardSummary } from "../services/dashboard.service.js";

export async function getDashboardSummaryController(req, res, next) {
  try {
    const data = await getDashboardSummary();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}
