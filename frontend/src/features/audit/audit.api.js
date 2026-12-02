import { api } from "@/lib/api";

export const auditApi = {
  listAuditLogs: (params) => api.get("/audit-logs", { params }),
};
