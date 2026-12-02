import { api } from "@/lib/api";

/**
 * Downloads a CSV export from a protected backend endpoint using the authenticated Axios client.
 */
export async function downloadCsvReport(endpoint, params = {}, filename = "report.csv") {
  const blobData = await api.get(endpoint, {
    params,
    responseType: "blob",
  });

  const blob =
    blobData instanceof Blob
      ? blobData
      : new Blob([blobData], { type: "text/csv;charset=utf-8;" });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
