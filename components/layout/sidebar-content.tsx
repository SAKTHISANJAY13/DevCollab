"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Check, ChevronDown, Columns3, FolderKanban, LayoutDashboard, Plus, Settings, Sparkles, Users, type LucideIcon } from "lucide-react";

import { useToast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import { appConfig, dashboardNav } from "@/lib/constants";
import { capitalize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useProjectModal } from "@/providers/project-modal-provider";
import { useWorkspace } from "@/providers/workspace-provider";
import type { WorkspaceSummary } from "@/types";

const iconMap: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  columns: Columns3,
  "folder-kanban": FolderKanban,
  users: Users,
  settings: Settings,
};

const isActive = (href: string, pathname: string) =>
  href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  const toast = useToast();
  const { openCreateModal } = useProjectModal();
  const { data } = useWorkspace();
  const [open, setOpen] = useState(false);
  const list = useApi<{ workspaces: WorkspaceSummary[] }>(open ? "/api/workspaces" : null);
  const memberCount = data?.members.length;

  const switchTo = async (workspaceId: string) => {
    setOpen(false);
    if (workspaceId === data?.workspace.id) return;
    try {
      await api("/api/workspaces/switch", { method: "POST", body: { workspaceId } });
      // A full load so every view and the live connection start clean.
      window.location.assign("/dashboard");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/60 px-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Sparkles className="h-4 w-4" aria-hidden />
        </span>
        <Link href="/dashboard" onClick={onNavigate} className="truncate text-[15px] font-semibold tracking-tight">
          {appConfig.name}
        </Link>
      </div>

      <div className="relative border-b border-border/60 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center gap-3 rounded-lg border border-border/60 bg-card/50 px-3 py-2.5 text-left transition-colors hover:bg-accent/80"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Building2 className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{data?.workspace.name ?? "Loading…"}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {data ? `${capitalize(data.role)} · ${memberCount} ${memberCount === 1 ? "member" : "members"}` : " "}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>

        {open ? (
          <>
            <button type="button" aria-label="Close workspace menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
            <div className="absolute left-3 right-3 top-full z-20 mt-1 rounded-lg border border-border bg-card p-1.5 shadow-xl">
              <p className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Switch workspace</p>
              <div className="max-h-48 overflow-y-auto">
                {list.loading ? <p className="px-2.5 py-1.5 text-xs text-muted-foreground">Loading…</p> : null}
                {list.data?.workspaces.map((ws) => (
                  <button key={ws.id} type="button" onClick={() => switchTo(ws.id)} className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-accent">
                    <span className="min-w-0 flex-1 truncate">{ws.name}</span>
                    {ws.id === data?.workspace.id ? <Check className="h-3.5 w-3.5 text-primary" aria-label="Current" /> : null}
                  </button>
                ))}
              </div>
              <Link href="/onboarding" onClick={onNavigate} className="mt-1 flex items-center gap-2 border-t border-border px-2.5 py-2 text-sm font-medium text-primary hover:bg-accent">
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Create workspace
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3" aria-label="Main">
        {dashboardNav.map((item) => {
          const Icon = iconMap[item.icon] ?? LayoutDashboard;
          const active = isActive(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                active ? "bg-accent text-foreground ring-1 ring-border/80" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active && "text-primary")} aria-hidden />
              {item.title}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-border/60 p-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full border border-border/60"
          onClick={() => {
            onNavigate?.();
            openCreateModal();
          }}
        >
          <Plus className="h-4 w-4" aria-hidden />
          New project
        </Button>
      </div>
    </div>
  );
}
