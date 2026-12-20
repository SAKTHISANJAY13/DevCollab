"use client";

import { Menu, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";

import { ProfileMenu } from "@/components/layout/profile-menu";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Button } from "@/components/ui/button";
import { dashboardNav } from "@/lib/constants";

type TopbarProps = { onMenuClick: () => void; assistantOpen: boolean; onToggleAssistant: () => void };

export function Topbar({ onMenuClick, assistantOpen, onToggleAssistant }: TopbarProps) {
  const pathname = usePathname() ?? "";
  const section = [...dashboardNav].reverse().find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/70 bg-background/80 px-3 sm:px-4 lg:px-6">
      <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={onMenuClick}>
        <Menu className="h-5 w-5" />
      </Button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">{section?.title}</p>
      <Button type="button" variant={assistantOpen ? "secondary" : "outline"} size="sm" onClick={onToggleAssistant} aria-expanded={assistantOpen}>
        <Sparkles className="h-4 w-4 text-primary" aria-hidden />
        AI assistant
      </Button>
      <NotificationBell />
      <ProfileMenu />
    </header>
  );
}
