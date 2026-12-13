"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { useToast } from "@/components/feedback/toast";
import { TaskFields, type TaskFormValues } from "@/components/kanban/task-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api-client";
import type { Person, Task, TaskStatus } from "@/types";

type CreateTaskModalProps = {
  projectId: string;
  initialStatus: TaskStatus;
  members: Person[];
  onClose: () => void;
  onCreated: (task: Task) => void;
};

/** Mounted only while open, so the form always starts empty. */
export function CreateTaskModal({ projectId, initialStatus, members, onClose, onCreated }: CreateTaskModalProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<TaskFormValues>({
    title: "",
    description: "",
    status: initialStatus,
    priority: "medium",
    assigneeId: "",
    dueDate: "",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { task } = await api<{ task: Task }>("/api/tasks", { method: "POST", body: { ...values, projectId } });
      onCreated(task);
      toast.success("Task created");
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>Teammates viewing this project see it immediately.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <TaskFields values={values} members={members} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={busy || values.title.trim().length < 2}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Create task
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
