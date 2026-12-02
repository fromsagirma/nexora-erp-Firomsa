import { TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDashboardError } from "@/features/dashboard/dashboard.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";

function SalesChartSection({ summaryQuery }) {
  const series = summaryQuery.data?.salesSeries ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Sales Revenue Trend</span>
        </CardTitle>
        <CardDescription>
          Confirmed and fulfilled sales order totals by order date (USD)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {summaryQuery.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : summaryQuery.isError ? (
          <ErrorState
            message={formatDashboardError(summaryQuery.error)}
            onRetry={summaryQuery.refetch}
          />
        ) : series.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No confirmed sales yet"
            description="Confirmed and fulfilled sales orders will appear here."
          />
        ) : (
          <div className="h-64 w-full" aria-label="Sales revenue bar chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  className="fill-muted-foreground"
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  className="fill-muted-foreground"
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [formatUsd(value), "Sales Total"]}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    color: "hsl(var(--foreground))",
                  }}
                />
                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export { SalesChartSection };
