"use client";

import { useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";

import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { ErrorState, Skeleton } from "@/components/feedback/states";
import { useToast } from "@/components/feedback/toast";
import { PageHeader } from "@/components/shared/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, fieldClass } from "@/components/ui/field";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api-client";
import { capitalize } from "@/lib/format";
import { AI_PROVIDERS } from "@/lib/validation";
import { useWorkspace } from "@/providers/workspace-provider";
import type { AiProvider, AiStatus, WorkspaceSummary } from "@/types";

const PROVIDER_NAMES: Record<AiProvider, string> = { openai: "OpenAI", anthropic: "Anthropic", gemini: "Google Gemini", groq: "Groq" };

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border/70 bg-card/60 p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const { data, error, reload, canManage } = useWorkspace();
  const toast = useToast();
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const [deleting, setDeleting] = useState(false);

  if (!data) {
    return error ? <ErrorState message={error} onRetry={reload} /> : <Skeleton className="h-64" />;
  }
  const { workspace, role } = data;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Your account, this workspace and the AI assistant." />

      <Section title="Account" description="Name, email, password and sign-in methods are managed by Clerk.">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={user?.fullName ?? "You"} src={user?.imageUrl} className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user?.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.primaryEmailAddress?.emailAddress}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => openUserProfile()}>Manage account</Button>
        </div>
      </Section>

      {/* Keyed so the form resets if the active workspace changes. */}
      <WorkspaceForm key={workspace.id} workspace={workspace} canEdit={canManage} onSaved={reload} />

      <AiKeys />

      {role === "owner" ? (
        <Section title="Delete workspace" description="Permanently removes this workspace, its projects, tasks, invitations and history.">
          <Button size="sm" className="bg-red-600 hover:bg-red-500" onClick={() => setDeleting(true)}>
            Delete “{workspace.name}”
          </Button>
        </Section>
      ) : null}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${workspace.name}?`}
        description="Every member loses access. This can't be undone."
        confirmLabel="Delete workspace"
        requireText={workspace.name}
        onConfirm={async () => {
          await api(`/api/workspaces/${workspace.id}`, { method: "DELETE" });
          toast.success("Workspace deleted");
          window.location.assign("/dashboard");
        }}
      />
    </div>
  );
}

function WorkspaceForm({ workspace, canEdit, onSaved }: { workspace: WorkspaceSummary; canEdit: boolean; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: workspace.name, slug: workspace.slug, description: workspace.description });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof values>) => setValues((v) => ({ ...v, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/workspaces/${workspace.id}`, { method: "PATCH", body: values });
      await onSaved();
      toast.success("Workspace updated");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Workspace" description={canEdit ? "Visible to everyone in the workspace." : "Only owners and admins can change these."}>
      <form onSubmit={submit}>
        <fieldset disabled={!canEdit || busy} className="space-y-3">
          <Field label="Name">
            <input className={fieldClass} required minLength={2} maxLength={60} value={values.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Slug" hint="Lowercase letters, numbers and hyphens.">
            <input className={fieldClass} required value={values.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} />
          </Field>
          <Field label="Description">
            <textarea className={fieldClass} rows={3} maxLength={500} value={values.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          {canEdit ? (
            <Button type="submit" size="sm">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Save changes
            </Button>
          ) : null}
        </fieldset>
      </form>
    </Section>
  );
}

function AiKeys() {
  const toast = useToast();
  const { data, error, reload, mutate } = useApi<AiStatus>("/api/ai/keys");
  const [provider, setProvider] = useState<AiProvider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);

  const change = async (method: "POST" | "PATCH" | "DELETE", body: object, message: string) => {
    setBusy(true);
    try {
      const status = await api<AiStatus>("/api/ai/keys", { method, body });
      mutate(() => status);
      setApiKey("");
      toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  let summary = "Loading…";
  if (data) {
    if (data.source === "personal") summary = `The assistant is using your ${PROVIDER_NAMES[data.provider!]} key. Usage is billed to you.`;
    else if (data.source === "platform") summary = `The assistant is using the shared ${PROVIDER_NAMES[data.provider!]} key provided by this app, with a daily limit.`;
    else summary = "No key is available. Add one to use the assistant.";
  }

  return (
    <Section title="AI assistant" description={summary}>
      {error && !data ? <ErrorState message={error} onRetry={reload} /> : null}

      {data && data.savedProviders.length > 0 ? (
        <ul className="mb-4 divide-y divide-border/60 rounded-lg border border-border">
          {data.savedProviders.map((p) => (
            <li key={p} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="flex-1">{PROVIDER_NAMES[p]} key saved</span>
              {data.source === "personal" && data.provider === p ? (
                <span className="text-xs font-medium text-emerald-400">In use</span>
              ) : (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => change("PATCH", { provider: p }, `Switched to your ${PROVIDER_NAMES[p]} key`)}>
                  Use
                </Button>
              )}
              <Button variant="ghost" size="sm" className="text-red-400" disabled={busy} onClick={() => change("DELETE", { provider: p }, "Key removed")}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {data?.source === "personal" && data.platformAvailable ? (
        <Button variant="outline" size="sm" className="mb-4" disabled={busy} onClick={() => change("PATCH", { provider: null }, "Switched to the shared key")}>
          Use the shared key instead
        </Button>
      ) : null}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void change("POST", { provider, apiKey }, "Key saved and selected");
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <Field label="Provider">
            <select className={fieldClass} value={provider} onChange={(e) => setProvider(e.target.value as AiProvider)}>
              {AI_PROVIDERS.map((p) => <option key={p} value={p}>{capitalize(PROVIDER_NAMES[p])}</option>)}
            </select>
          </Field>
          <Field label="API key" hint="Stored encrypted and never shown again.">
            <input type="password" autoComplete="off" className={fieldClass} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" size="sm" disabled={busy || apiKey.trim().length < 10}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          Save key
        </Button>
      </form>
    </Section>
  );
}
