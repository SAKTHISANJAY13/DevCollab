import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingGrid } from "@/components/feedback/states";
import { KanbanBoard } from "@/components/kanban/kanban-board";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Board",
};

export default function BoardPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Board" description="Drag cards to change status or order. Press and hold on touch screens." />
      <Suspense fallback={<LoadingGrid className="h-64" />}>
        <KanbanBoard />
      </Suspense>
    </div>
  );
}
