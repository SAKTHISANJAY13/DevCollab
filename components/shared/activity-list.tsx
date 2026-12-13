import Link from "next/link";

import { Avatar } from "@/components/ui/avatar";
import { formatDateTime } from "@/lib/format";
import type { Activity } from "@/types";

export function ActivityList({ activities, showProject = false }: { activities: Activity[]; showProject?: boolean }) {
  if (activities.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No activity yet.</p>;

  return (
    <ul className="divide-y divide-border/60">
      {activities.map((a) => (
        <li key={a.id} className="flex gap-3 py-3">
          <Avatar name={a.actor.name} src={a.actor.avatarUrl} />
          <div className="min-w-0 text-sm">
            <p className="break-words text-muted-foreground">
              <span className="font-medium text-foreground">{a.actor.name}</span> {a.action} <span className="text-foreground">{a.target}</span>
            </p>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>
              {formatDateTime(a.timestamp)}
              {showProject && a.projectId && a.projectName ? (
                <>
                  {" · "}
                  <Link href={`/dashboard/projects/${a.projectId}`} className="hover:text-primary">
                    {a.projectName}
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
