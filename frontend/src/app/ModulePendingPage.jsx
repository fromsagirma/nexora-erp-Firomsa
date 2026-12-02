import { Link } from "react-router";
import { ArrowLeft, Clock } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";

function ModulePendingPage({ title, description }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={<StatusBadge status="pending" label="Module pending" />}
      />
      <EmptyState
        icon={Clock}
        title="Module implementation pending"
        description="This module shell is wired and ready. Business workflows and API integration will be implemented in upcoming phases."
      />
    </div>
  );
}

function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      description="The requested route does not exist in this application shell."
      action={
        <Button asChild variant="outline">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Link>
        </Button>
      }
    />
  );
}

export { ModulePendingPage, NotFoundPage };
