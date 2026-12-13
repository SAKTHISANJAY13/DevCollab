"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { useToast } from "@/components/feedback/toast";
import { MemberPicker } from "@/components/projects/member-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, fieldClass } from "@/components/ui/field";
import { api, errorMessage } from "@/lib/api-client";
import { capitalize } from "@/lib/format";
import { PRIORITIES, PROJECT_CATEGORIES, PROJECT_STATUSES, type CreateProjectInput } from "@/lib/validation";
import { useWorkspace } from "@/providers/workspace-provider";
import type { Project } from "@/types";

/** Creates a project, or edits `project` when given. Mounted only while open. */
export function ProjectFormModal({ project, onClose, onSaved }: { project?: Project; onClose: () => void; onSaved: (project: Project) => void }) {
  const toast = useToast();
  const members = useWorkspace().data?.members ?? [];
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<CreateProjectInput>(() => ({
    name: project?.name ?? "",
    description: project?.description ?? "",
    requirements: project?.requirements ?? "",
    category: (PROJECT_CATEGORIES as readonly string[]).includes(project?.category ?? "")
      ? (project!.category as CreateProjectInput["category"])
      : "Web Application",
    status: project?.status ?? "planning",
    priority: project?.priority ?? "medium",
    startDate: project?.startDate ?? "",
    dueDate: project?.dueDate ?? "",
    members: project?.members.map((m) => m.id) ?? [],
  }));
  const set = (patch: Partial<CreateProjectInput>) => setValues((v) => ({ ...v, ...patch }));
  const datesInvalid = Boolean(values.startDate && values.dueDate && values.startDate > values.dueDate);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const result = project
        ? await api<{ project: Project }>(`/api/projects/${project.id}`, { method: "PATCH", body: values })
        : await api<{ project: Project }>("/api/projects", { method: "POST", body: values });
      toast.success(project ? "Project updated" : "Project created");
      onSaved(result.project);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[min(640px,calc(100vw-1rem))] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>Only the name is required.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="Name">
            <input className={fieldClass} required minLength={2} maxLength={100} value={values.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Description">
            <textarea className={fieldClass} rows={3} maxLength={2000} value={values.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <Field label="Goals and requirements" hint="The AI assistant can use this as context.">
            <textarea className={fieldClass} rows={3} maxLength={4000} value={values.requirements} onChange={(e) => set({ requirements: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Category">
              <select className={fieldClass} value={values.category} onChange={(e) => set({ category: e.target.value as CreateProjectInput["category"] })}>
                {PROJECT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select className={fieldClass} value={values.status} onChange={(e) => set({ status: e.target.value as CreateProjectInput["status"] })}>
                {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{capitalize(s)}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select className={fieldClass} value={values.priority} onChange={(e) => set({ priority: e.target.value as CreateProjectInput["priority"] })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{capitalize(p)}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start date">
              <input type="date" className={fieldClass} value={values.startDate} onChange={(e) => set({ startDate: e.target.value })} />
            </Field>
            <Field label="Due date">
              <input type="date" className={fieldClass} value={values.dueDate} min={values.startDate || undefined} onChange={(e) => set({ dueDate: e.target.value })} />
            </Field>
          </div>
          {datesInvalid ? <p className="text-xs text-red-400">The due date is before the start date.</p> : null}
          <MemberPicker members={members} selected={values.members} onChange={(ids) => set({ members: ids })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={busy || values.name.trim().length < 2 || datesInvalid}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {project ? "Save changes" : "Create project"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
