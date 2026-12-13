"use client";

import { createContext, useContext, useEffect } from "react";

import { useApi } from "@/hooks/use-api";
import { useRealtime } from "@/providers/realtime-provider";
import type { WorkspaceData } from "@/types";

type WorkspaceContextValue = {
  data: WorkspaceData | null;
  error: string;
  reload: () => Promise<void>;
  canManage: boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}

/** One shared copy of the active workspace, its members and invitations. */
export function WorkspaceProvider({ workspaceId, children }: { workspaceId: string; children: React.ReactNode }) {
  const { data, error, reload } = useApi<WorkspaceData>("/api/workspace");

  useRealtime({ "team.changed": () => void reload() }, reload);

  // Removed from this workspace, or it was deleted: start again from a fresh page.
  useEffect(() => {
    if (data && data.workspace.id !== workspaceId) window.location.assign("/dashboard");
    if (error === "Create or join a workspace first") window.location.assign("/onboarding");
  }, [data, error, workspaceId]);

  const canManage = data ? data.role !== "member" : false;

  return <WorkspaceContext.Provider value={{ data, error, reload, canManage }}>{children}</WorkspaceContext.Provider>;
}
