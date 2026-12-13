"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, Loader2, UserPlus, X } from "lucide-react";

import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { ErrorState, Skeleton } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { PageHeader } from "@/components/shared/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, fieldClass } from "@/components/ui/field";
import { api, errorMessage } from "@/lib/api-client";
import { capitalize, formatDate } from "@/lib/format";
import { useWorkspace } from "@/providers/workspace-provider";
import type { Invitation, Member } from "@/types";

const inviteUrl = (token: string) => `${window.location.origin}/invite/${token}`;

function Team() {
  const toast = useToast();
  const { data, error, reload, canManage } = useWorkspace();
  const [inviting, setInviting] = useState(useSearchParams()?.get("invite") === "1");
  const [removing, setRemoving] = useState<Member | null>(null);
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  if (!data) {
    return error ? <ErrorState message={error} onRetry={reload} /> : <Skeleton className="h-64" />;
  }

  const { workspace, role, currentUserId, members, invitations } = data;
  const memberUrl = (id: string) => `/api/workspaces/${workspace.id}/members/${id}`;

  const changeRole = async (member: Member, next: string) => {
    try {
      await api(memberUrl(member.id), { method: "PATCH", body: { role: next } });
      await reload();
      toast.success(`${member.name} is now ${next === "admin" ? "an admin" : "a member"}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={`Who has access to ${workspace.name}.`}
        action={
          canManage ? (
            <Button size="sm" onClick={() => setInviting(true)}>
              <UserPlus className="h-4 w-4" aria-hidden />
              Invite
            </Button>
          ) : undefined
        }
      />

      <ul className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card/60">
        {members.map((m) => {
          const isSelf = m.id === currentUserId;
          const canRemove = !isSelf && m.role !== "owner" && (role === "owner" || (role === "admin" && m.role === "member"));
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={m.name} src={m.avatarUrl} className="h-9 w-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.name} {isSelf ? <span className="text-muted-foreground">(you)</span> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
              </div>
              {role === "owner" && m.role !== "owner" ? (
                <select aria-label={`Role for ${m.name}`} className={`${fieldClass} w-32`} value={m.role} onChange={(e) => changeRole(m, e.target.value)}>
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              ) : (
                <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">{capitalize(m.role)}</span>
              )}
              {canRemove ? (
                <Button variant="ghost" size="sm" className="text-red-400" onClick={() => setRemoving(m)}>
                  Remove
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canManage ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Pending invitations</h2>
          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending invitations.</p>
          ) : (
            <ul className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card/60">
              {invitations.map((i) => (
                <li key={i.token} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{i.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {capitalize(i.role)} · invited by {i.invitedBy} · expires {formatDate(i.expiresAt.slice(0, 10))}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => copy(i.token)}>
                    <Copy className="h-4 w-4" aria-hidden />
                    Copy link
                  </Button>
                  <Button variant="ghost" size="sm" className="text-red-400" onClick={() => setRevoking(i)}>
                    <X className="h-4 w-4" aria-hidden />
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {inviting && canManage ? (
        <InviteDialog workspaceId={workspace.id} canInviteAdmin={role === "owner"} onClose={() => setInviting(false)} onCreated={reload} />
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.name ?? "member"}?`}
        description="They lose access immediately and are unassigned from their tasks."
        confirmLabel="Remove member"
        onConfirm={async () => {
          await api(memberUrl(removing!.id), { method: "DELETE" });
          await reload();
          toast.success("Member removed");
        }}
      />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title="Revoke this invitation?"
        description={`The link sent to ${revoking?.email ?? ""} stops working.`}
        confirmLabel="Revoke"
        onConfirm={async () => {
          await api(`/api/invitations/${revoking!.token}`, { method: "DELETE" });
          await reload();
          toast.success("Invitation revoked");
        }}
      />
    </div>
  );
}

function InviteDialog({
  workspaceId,
  canInviteAdmin,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  canInviteAdmin: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { invitation } = await api<{ invitation: { token: string } }>(`/api/workspaces/${workspaceId}/invite`, { method: "POST", body: { email, role } });
      setLink(inviteUrl(invitation.token));
      await onCreated();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            DevCollab doesn’t send email. You get a link to share; it works for 7 days and only for someone signed in with this address.
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="mt-4 space-y-3">
            <input aria-label="Invite link" className={fieldClass} readOnly value={link} onFocus={(e) => e.target.select()} />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Invite link copied"), () => toast.error("Couldn't copy the link"))}
              >
                <Copy className="h-4 w-4" aria-hidden />
                Copy link
              </Button>
              <Button size="sm" onClick={onClose}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <Field label="Email address">
              <input type="email" required className={fieldClass} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Role" hint={role === "admin" ? "Admins can manage members and workspace settings." : "Members can work on all projects and tasks."}>
              <select className={fieldClass} value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="member">Member</option>
                {canInviteAdmin ? <option value="admin">Admin</option> : null}
              </select>
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Create invite link
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function TeamPage() {
  return (
    <Suspense>
      <Team />
    </Suspense>
  );
}
