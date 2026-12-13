import { redirect } from "next/navigation";

import { ToastProvider } from "@/components/feedback/toast";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { findActiveWorkspace, getCurrentUser } from "@/lib/server/auth/authz";
import { ProjectModalProvider } from "@/providers/project-modal-provider";
import { RealtimeProvider } from "@/providers/realtime-provider";
import { WorkspaceProvider } from "@/providers/workspace-provider";

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const workspace = await findActiveWorkspace(user._id);
  if (!workspace) redirect("/onboarding");

  const workspaceId = String(workspace._id);

  return (
    <ToastProvider>
      <RealtimeProvider workspaceId={workspaceId}>
        <WorkspaceProvider workspaceId={workspaceId}>
          <ProjectModalProvider>
            <DashboardShell>{children}</DashboardShell>
          </ProjectModalProvider>
        </WorkspaceProvider>
      </RealtimeProvider>
    </ToastProvider>
  );
}
