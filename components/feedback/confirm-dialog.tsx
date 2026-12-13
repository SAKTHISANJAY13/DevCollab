"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

import { useToast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fieldClass } from "@/components/ui/field";
import { errorMessage } from "@/lib/api-client";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** When set, the user must type this exact text before confirming. */
  requireText?: string;
  onConfirm: () => Promise<unknown>;
};

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, requireText, onConfirm }: ConfirmDialogProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");

  const close = (next: boolean) => {
    if (!next) setTyped("");
    onOpenChange(next);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      close(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {requireText ? (
          <label className="mt-4 block space-y-1.5 text-xs text-muted-foreground">
            <span>
              Type <strong className="text-foreground">{requireText}</strong> to confirm
            </span>
            <input className={fieldClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => close(false)} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" className="bg-red-600 hover:bg-red-500" onClick={confirm} disabled={busy || (!!requireText && typed !== requireText)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
