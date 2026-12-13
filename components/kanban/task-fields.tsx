import { Field, fieldClass } from "@/components/ui/field";
import { capitalize, STATUS_LABELS } from "@/lib/format";
import { PRIORITIES, TASK_STATUSES } from "@/lib/validation";
import type { Person, Priority, TaskStatus } from "@/types";

export type TaskFormValues = {
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string;
  dueDate: string;
};

export function TaskFields({
  values,
  members,
  onChange,
}: {
  values: TaskFormValues;
  members: Person[];
  onChange: (patch: Partial<TaskFormValues>) => void;
}) {
  return (
    <>
      <Field label="Title">
        <input className={fieldClass} required minLength={2} maxLength={160} value={values.title} onChange={(e) => onChange({ title: e.target.value })} />
      </Field>
      <Field label="Description">
        <textarea className={fieldClass} rows={3} maxLength={4000} placeholder="Add context, links or acceptance criteria" value={values.description} onChange={(e) => onChange({ description: e.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status">
          <select className={fieldClass} value={values.status} onChange={(e) => onChange({ status: e.target.value as TaskStatus })}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select className={fieldClass} value={values.priority} onChange={(e) => onChange({ priority: e.target.value as Priority })}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{capitalize(p)}</option>
            ))}
          </select>
        </Field>
        <Field label="Assignee">
          <select className={fieldClass} value={values.assigneeId} onChange={(e) => onChange({ assigneeId: e.target.value })}>
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Due date">
          <input type="date" className={fieldClass} value={values.dueDate} onChange={(e) => onChange({ dueDate: e.target.value })} />
        </Field>
      </div>
    </>
  );
}
