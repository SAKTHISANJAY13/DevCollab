"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { AssistantPanel } from "@/components/chatbot/assistant-panel";
import { SidebarContent } from "@/components/layout/sidebar-content";
import { Topbar } from "@/components/layout/topbar";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="dashboard-shell flex h-dvh w-full overflow-hidden bg-background text-foreground antialiased">
      <aside className="hidden w-[240px] shrink-0 flex-col border-r border-border/70 bg-secondary/30 lg:flex">
        <SidebarContent />
      </aside>

      {menuOpen ? (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMenuOpen(false)} />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[min(280px,100vw-3rem)] flex-col border-r border-border bg-secondary shadow-2xl lg:hidden">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </aside>
        </>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuClick={() => setMenuOpen(true)} assistantOpen={assistantOpen} onToggleAssistant={() => setAssistantOpen((v) => !v)} />
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Kept mounted so the conversation survives closing the panel. */}
      <AssistantPanel open={assistantOpen} onOpenChange={setAssistantOpen} />
    </div>
  );
}
