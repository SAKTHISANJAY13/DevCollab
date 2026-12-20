"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2, MessageSquare, MoveRight, UserCheck, Users, type LucideIcon } from "lucide-react";

import { useToast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/use-notifications";
import { api, errorMessage } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";
import type { AppNotification } from "@/types";

const ICONS: Record<AppNotification["type"], LucideIcon> = {
  task_assigned: UserCheck,
  task_status: MoveRight,
  comment: MessageSquare,
  invitation: Users,
};

export function NotificationBell() {
  const router = useRouter();
  const toast = useToast();
  const workspaceId = useWorkspace().data?.workspace.id;
  const { items, unread, error, hasMore, reload, loadMore, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const visit = async (n: AppNotification) => {
    if (!n.isRead) void markRead(n.id);
    if (!n.href) {
      toast.error("That invitation is no longer pending.");
      return;
    }
    setOpen(false);
    // An invitation's workspace isn't one you belong to yet.
    if (n.type !== "invitation" && workspaceId && n.workspaceId !== workspaceId) {
      try {
        await api("/api/workspaces/switch", { method: "POST", body: { workspaceId: n.workspaceId } });
        window.location.assign(n.href);
      } catch (err) {
        toast.error(errorMessage(err));
      }
      return;
    }
    router.push(n.href);
  };

  return (
    <div ref={root} className="shrink-0 sm:relative">
      <button
        ref={trigger}
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => {
          if (!open) void reload();
          setOpen(!open);
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        {unread ? (
          <span data-testid="unread-badge" className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <section
          aria-label="Notifications"
          className="fixed left-3 right-3 top-14 z-50 overflow-hidden rounded-xl border border-border bg-card shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <header className="flex items-center gap-2 border-b border-border px-3 py-2">
            <h2 className="flex-1 text-sm font-semibold">Notifications</h2>
            <Button variant="ghost" size="sm" onClick={markAllRead} disabled={!unread}>
              <CheckCheck className="h-4 w-4" aria-hidden />
              Mark all as read
            </Button>
          </header>

          <div className="max-h-[min(28rem,70dvh)] overflow-y-auto">
            {error ? (
              <div className="space-y-2 p-4 text-center text-sm">
                <p className="text-red-400">{error}</p>
                <Button variant="outline" size="sm" onClick={reload}>Try again</Button>
              </div>
            ) : null}
            {!items && !error ? <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" /> : null}
            {items?.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto mb-2 h-6 w-6 text-muted-foreground" aria-hidden />
                <p className="text-sm font-medium">No notifications yet</p>
                <p className="text-xs text-muted-foreground">Assignments, comments and invitations will show up here.</p>
              </div>
            ) : null}
            <ul className="divide-y divide-border/60">
              {items?.map((n) => {
                const Icon = ICONS[n.type];
                return (
                  <li key={n.id} className={cn("flex items-start gap-1", !n.isRead && "bg-primary/10")}>
                    <button type="button" onClick={() => visit(n)} className="flex min-w-0 flex-1 gap-3 px-3 py-2.5 text-left hover:bg-accent/60">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{n.title}</span>
                        <span className="block break-words text-xs text-muted-foreground">{n.message}</span>
                        <time dateTime={n.createdAt} className="block pt-0.5 text-[11px] text-muted-foreground">{timeAgo(n.createdAt)}</time>
                      </span>
                    </button>
                    {!n.isRead ? (
                      <button type="button" onClick={() => markRead(n.id)} aria-label={`Mark as read: ${n.title}`} title="Mark as read" className="mr-1 mt-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-accent">
                        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {hasMore ? (
              <button type="button" onClick={loadMore} className="w-full border-t border-border py-2 text-xs font-medium text-primary hover:bg-accent/60">
                Load older
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
