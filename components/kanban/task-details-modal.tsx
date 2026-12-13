"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { ErrorState, Skeleton } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { TaskFields, type TaskFormValues } from "@/components/kanban/task-fields";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fieldClass } from "@/components/ui/field";
import { upsert, useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { useRealtime } from "@/providers/realtime-provider";
import type { Activity, Comment, Person, Task } from "@/types";

type Details = { task: Task; comments: Comment[]; activities: Activity[] };

type TaskDetailsModalProps = {
  taskId: string;
  members: Person[];
  onClose: () => void;
  onChanged: (task: Task) => void;
  onDeleted: (taskId: string) => void;
};

export function TaskDetailsModal({ taskId, members, onClose, onChanged, onDeleted }: TaskDetailsModalProps) {
  const toast = useToast();
  const { data, error, reload, mutate } = useApi<Details>(`/api/tasks/${taskId}`);
  // Only the fields this user has edited; everything else follows live updates.
  const [draft, setDraft] = useState<Partial<TaskFormValues>>({});
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");
  const [posting, setPosting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useRealtime(
    {
      "task.upserted": ({ task }) => {
        if (task.id === taskId) mutate((d) => ({ ...d, task }));
      },
      "task.deleted": (event) => {
        if (event.taskId === taskId) onClose();
      },
      "comment.added": (event) => {
        if (event.taskId === taskId) mutate((d) => ({ ...d, comments: upsert(d.comments, event.comment, "end") }));
      },
      "activity.created": ({ activity }) => {
        if (activity.taskId === taskId) mutate((d) => ({ ...d, activities: upsert(d.activities, activity) }));
      },
    },
    reload,
  );

  const task = data?.task;
  const values: TaskFormValues | null = task
    ? {
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        assigneeId: task.assignee?.id ?? "",
        dueDate: task.dueDate,
        ...draft,
      }
    : null;
  const dirty = Object.keys(draft).length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await api<{ task: Task }>(`/api/tasks/${taskId}`, { method: "PATCH", body: draft });
      mutate((d) => ({ ...d, task: result.task }));
      onChanged(result.task);
      setDraft({});
      toast.success("Task saved");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    try {
      const result = await api<{ comment: Comment }>(`/api/tasks/${taskId}/comments`, { method: "POST", body: { content: comment } });
      mutate((d) => ({ ...d, comments: upsert(d.comments, result.comment, "end") }));
      setComment("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPosting(false);
    }
  };

  const remove = async () => {
    await api(`/api/tasks/${taskId}`, { method: "DELETE" });
    onDeleted(taskId);
    toast.success("Task deleted");
    onClose();
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90dvh] w-[min(640px,calc(100vw-1rem))] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Task details</DialogTitle>
            <DialogDescription className="sr-only">Edit the task, discuss it and review its history.</DialogDescription>
          </DialogHeader>

          {error && !data ? <div className="mt-4"><ErrorState message={error} onRetry={reload} /></div> : null}
          {!data && !error ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-10" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : null}

          {data && values ? (
            <div className="mt-4 space-y-6">
              <form onSubmit={save} className="space-y-3">
                <TaskFields values={values} members={members} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
                <div className="flex items-center justify-between gap-2">
                  <Button type="button" variant="ghost" size="sm" className="text-red-400 hover:text-red-300" onClick={() => setConfirming(true)}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Delete
                  </Button>
                  <div className="flex gap-2">
                    {dirty ? <Button type="button" variant="outline" size="sm" onClick={() => setDraft({})}>Discard</Button> : null}
                    <Button type="submit" size="sm" disabled={!dirty || saving}>
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                      Save changes
                    </Button>
                  </div>
                </div>
              </form>

              <section className="space-y-3 border-t border-border pt-4">
                <h3 className="text-sm font-semibold">Comments ({data.comments.length})</h3>
                {data.comments.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet.</p> : null}
                {data.comments.map((c) => (
                  <div key={c.id} className="flex gap-2.5">
                    <Avatar name={c.author.name} src={c.author.avatarUrl} />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{c.author.name}</span> · {formatDateTime(c.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-sm">{c.content}</p>
                    </div>
                  </div>
                ))}
                <form onSubmit={postComment} className="flex gap-2">
                  <input aria-label="Comment" className={fieldClass} maxLength={2000} placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
                  <Button type="submit" size="sm" disabled={posting || !comment.trim()}>
                    {posting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                    Post
                  </Button>
                </form>
              </section>

              <section className="space-y-2 border-t border-border pt-4">
                <h3 className="text-sm font-semibold">History</h3>
                {data.activities.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : null}
                <ul className="space-y-1.5">
                  {data.activities.map((a) => (
                    <li key={a.id} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{a.actor.name}</span> {a.action} “{a.target}” · {formatDateTime(a.timestamp)}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this task?"
        description="Its comments and history are removed too. This can't be undone."
        confirmLabel="Delete task"
        onConfirm={remove}
      />
    </>
  );
}
