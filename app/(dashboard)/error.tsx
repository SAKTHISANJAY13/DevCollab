"use client";

import { ErrorState } from "@/components/feedback/states";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <ErrorState message="Something went wrong while loading this page." onRetry={reset} />
    </div>
  );
}
