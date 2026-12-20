"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useClerk, useUser } from "@clerk/nextjs";
import { ChevronDown, Loader2, LogOut, Settings, UserRound } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";

const itemClass = "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-accent disabled:opacity-60";

/** The signed-in user's account menu, including Sign out. */
export function ProfileMenu() {
  const { user } = useUser();
  const inDashboard = usePathname()?.startsWith("/dashboard");
  const { signOut, openUserProfile } = useClerk();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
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

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const name = user?.fullName || email || "Account";

  const leave = async () => {
    setLeaving(true);
    try {
      await signOut({ redirectUrl: "/sign-in" });
    } catch (err) {
      console.error("Sign out failed:", err);
      setLeaving(false);
    }
  };

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full border border-border bg-card/60 p-0.5 pr-1.5 text-sm transition-colors hover:bg-accent sm:pr-2"
      >
        <Avatar name={name} src={user?.imageUrl} className="h-7 w-7" />
        <span className="hidden max-w-32 truncate font-medium text-foreground md:block">{user?.firstName || name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-card p-1.5 text-foreground shadow-2xl">
          <div className="flex items-center gap-3 border-b border-border px-2.5 pb-3 pt-1.5">
            <Avatar name={name} src={user?.imageUrl} className="h-9 w-9" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-muted-foreground" title={email}>
                {email}
              </p>
            </div>
          </div>
          <div className="py-1">
            {inDashboard ? (
              <Link href="/dashboard/settings" className={itemClass} onClick={() => setOpen(false)}>
                <Settings className="h-4 w-4 text-muted-foreground" aria-hidden />
                Settings
              </Link>
            ) : null}
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                openUserProfile();
              }}
            >
              <UserRound className="h-4 w-4 text-muted-foreground" aria-hidden />
              Manage account
            </button>
          </div>
          <div className="border-t border-border pt-1">
            <button type="button" className={`${itemClass} font-medium text-red-400`} disabled={leaving} onClick={leave}>
              {leaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogOut className="h-4 w-4" aria-hidden />}
              {leaving ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
