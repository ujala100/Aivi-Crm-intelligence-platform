import { useState } from "react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Account } from "./types";

export function QuickPitchDialog({ account, open, onOpenChange }: { account: Account | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  const workspace = account?.workspace;
  const pitch = account && workspace ? `Hi ${account.primary_contact_name || "there"}, I’m reaching out from ${WORKSPACE_LABELS[workspace].productName}. We help teams like ${account.name} move their growth plans forward with a clear, measurable workflow. Would you have 15 minutes this week to explore whether it fits your priorities?` : "";
  async function copyPitch() { await navigator.clipboard.writeText(pitch); setCopied(true); }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-xl rounded-3xl border-border/60 bg-card/95 backdrop-blur-xl"><DialogHeader><DialogTitle>Quick pitch</DialogTitle><DialogDescription>A workspace-aware opening you can personalize before sending.</DialogDescription></DialogHeader>{account && <><div className="rounded-2xl border border-border/60 bg-background/50 p-4 text-sm leading-6">{pitch}</div><div className="flex justify-end"><Button onClick={() => void copyPitch()}>{copied ? "Copied" : "Copy pitch"}</Button></div></>}</DialogContent></Dialog>;
}
