import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { auditApi } from "@/features/audit/audit.api";

export const auditKeys = {
  all: ["audit-logs"],
  list: (params) => [...auditKeys.all, "list", params],
};

export function useAuditLogs(params, options = {}) {
  return useQuery({
    queryKey: auditKeys.list(params),
    queryFn: () => auditApi.listAuditLogs(params),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 20 },
  });
}
