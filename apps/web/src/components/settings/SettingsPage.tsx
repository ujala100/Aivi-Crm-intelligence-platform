import { useState, type FormEvent } from "react";
import { CheckIcon, SlidersHorizontalIcon, WebhookIcon } from "lucide-react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { DialerSettings } from "@/components/dialer/DialerSettings";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

const DEFAULT_DAILY_TARGET = 225;

function targetKey(workspace: string) {
  return `revenue-daily-target-${workspace}`;
}

export function SettingsPage() {
  const workspace = useCurrentWorkspace();
  const workspaceName = WORKSPACE_LABELS[workspace].productName;
  const [draftTarget, setDraftTarget] = useState(() => {
    const saved = localStorage.getItem(targetKey(workspace));
    return saved ?? String(DEFAULT_DAILY_TARGET);
  });
  const [dailyTarget, setDailyTarget] = useState(() => {
    const saved = Number(localStorage.getItem(targetKey(workspace)));
    return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_DAILY_TARGET;
  });

  function save(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(draftTarget);
    if (!Number.isFinite(parsed) || parsed < 10 || parsed > 500) {
      toast.error("Daily target must be between 10 and 500 calls.");
      return;
    }
    localStorage.setItem(targetKey(workspace), String(parsed));
    setDailyTarget(parsed);
    toast.success("Settings saved", { description: `${workspaceName} configuration updated.` });
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="text-xs font-medium text-muted-foreground">{workspaceName} · Configuration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage daily rep targets and dialer integration.</p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[20px] bg-gradient-to-br from-primary to-primary-hover p-5 text-primary-foreground">
          <p className="text-xs font-medium text-primary-foreground/80">Active workspace</p>
          <p className="mt-2 text-2xl font-bold leading-tight">{workspaceName}</p>
          <p className="mt-1.5 text-xs text-primary-foreground/80">Workspace configuration</p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Appearance</p>
          <p className="mt-2 text-2xl font-bold leading-tight">Light mode</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Blue glass · Soft gradients</p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Daily target</p>
          <p className="mt-2 text-2xl font-bold leading-tight tabular-nums">{dailyTarget} calls</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Per rep daily goal</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form onSubmit={save} className="space-y-4 rounded-[20px] border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontalIcon className="size-4 text-primary" />
            <h2 className="font-semibold">Workspace preferences</h2>
          </div>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1.5 font-medium text-muted-foreground">
              <span>Workspace name</span>
              <input readOnly value={workspaceName} className="h-9 w-full rounded-[10px] border border-input bg-muted/60 px-3 text-sm text-muted-foreground" />
            </label>
            <label className="block space-y-1.5 font-medium text-muted-foreground">
              <span>Entity label</span>
              <input readOnly value={WORKSPACE_LABELS[workspace].accountNoun} className="h-9 w-full rounded-[10px] border border-input bg-muted/60 px-3 text-sm text-muted-foreground" />
            </label>
            <label className="block space-y-1.5 font-medium text-muted-foreground">
              <span>Daily call target</span>
              <input
                type="number"
                min={10}
                max={500}
                value={draftTarget}
                onChange={(event) => setDraftTarget(event.target.value)}
                className="h-9 w-full rounded-[10px] border border-input bg-card px-3 text-sm tabular-nums focus:ring-2 focus:ring-ring focus:outline-none"
              />
              <span className="block text-[11px] font-normal">Stored for this workspace on this device.</span>
            </label>
          </div>
          <div className="flex justify-end">
            <Button type="submit"><CheckIcon />Save settings</Button>
          </div>
        </form>

        <section className="space-y-4 rounded-[20px] border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <WebhookIcon className="size-4 text-primary" />
            <h2 className="font-semibold">Dialer webhook</h2>
          </div>
          <p className="text-xs text-muted-foreground">Configure the cloud dialer secret and review webhook delivery logs.</p>
          <DialerSettings />
        </section>
      </div>
    </div>
  );
}
