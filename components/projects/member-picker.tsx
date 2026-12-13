import { Avatar } from "@/components/ui/avatar";
import type { Person } from "@/types";

export function MemberPicker({ members, selected, onChange }: { members: Person[]; selected: string[]; onChange: (ids: string[]) => void }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-medium text-muted-foreground">Project members</legend>
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
        {members.map((m) => (
          <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent">
            <input
              type="checkbox"
              checked={selected.includes(m.id)}
              onChange={(e) => onChange(e.target.checked ? [...selected, m.id] : selected.filter((id) => id !== m.id))}
            />
            <Avatar name={m.name} src={m.avatarUrl} className="h-6 w-6" />
            <span className="truncate">{m.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
