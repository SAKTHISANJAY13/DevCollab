"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";

import { ProjectFormModal } from "@/components/projects/project-form-modal";

const ProjectModalContext = createContext<{ openCreateModal: () => void } | null>(null);

export function useProjectModal() {
  const context = useContext(ProjectModalContext);
  if (!context) throw new Error("useProjectModal must be used inside ProjectModalProvider");
  return context;
}

/** Lets the sidebar, dashboard and projects page open the same "New project" form. */
export function ProjectModalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const openCreateModal = useCallback(() => setOpen(true), []);

  return (
    <ProjectModalContext.Provider value={{ openCreateModal }}>
      {children}
      {open ? <ProjectFormModal onClose={() => setOpen(false)} onSaved={(p) => router.push(`/dashboard/projects/${p.id}`)} /> : null}
    </ProjectModalContext.Provider>
  );
}
