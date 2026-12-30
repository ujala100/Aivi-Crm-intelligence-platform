import { PhoneCallIcon } from "lucide-react";
import { useState } from "react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAccounts } from "@/components/pipeline/useAccounts";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import { LogCallSheet } from "./LogCallSheet";
import type { Account } from "@/components/pipeline/types";

const filters = ["All activity", "Connected", "Follow-up"] as const;
export function CallsPage() {
  const workspace = useCurrentWorkspace();
  const { data, isError, retry } = useAccounts(workspace);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All activity");
  const [selected, setSelected] = useState<Account | null>(null);
  const [calling, setCalling] = useState<Account | null>(null);
  const accounts = data?.accounts.slice(0, 4) ?? [];
  const visibleAccounts = accounts.filter((_account, index) => filter === "All activity" || (filter === "Connected" ? index % 2 === 0 : index % 2 === 1));
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">Calls and conversation history</p><h2 className="mt-1 text-2xl font-semibold">Calls</h2><p className="mt-1 text-sm text-muted-foreground">Review recent outreach and plan the next touchpoint.</p></header>
      <Badge variant="amber">Sample data · TODO(api)</Badge>
      {isError && <div role="alert" className="rounded-2xl border border-destructive/20 bg-card/60 p-5 text-sm">Call sample data could not load. <Button variant="link" onClick={() => void retry()}>Try again</Button></div>}
      <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Outreach queued</p><p className="mt-2 text-2xl font-semibold">{accounts.length}</p></article><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Connected</p><p className="mt-2 text-2xl font-semibold">{Math.max(0, accounts.length - 1)}</p></article><article className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl"><p className="text-xs text-muted-foreground">Follow-up needed</p><p className="mt-2 text-2xl font-semibold">1</p></article></div>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Recent activity</h3><p className="mt-1 text-sm text-muted-foreground">Sample call outcomes based on your workspace leads.</p></div><div className="flex flex-wrap gap-1 rounded-full border border-border/60 bg-background/50 p-1">{filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-xs ${filter === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{item}</button>)}</div></div>
        <div className="mt-4 divide-y divide-border/70">{visibleAccounts.map((account, index) => <article key={account.account_id} className="flex flex-wrap items-center gap-3 py-4"><span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><PhoneCallIcon className="size-4" /></span><button type="button" className="min-w-40 flex-1 text-left" onClick={() => setSelected(account)}><p className="text-sm font-medium">{account.name}</p><p className="mt-1 text-xs text-muted-foreground">{index % 2 === 0 ? "Discovery conversation" : "Scheduled follow-up"} · Sample activity</p></button><span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{index % 2 === 0 ? "Connected" : "Follow-up"}</span><time className="text-xs text-muted-foreground">{index + 1}h ago</time><Button size="sm" variant="outline" onClick={() => setCalling(account)}>Log call</Button></article>)}</div>
        {!accounts.length && !isError && <p className="py-8 text-center text-sm text-muted-foreground">Loading sample activity…</p>}
      </section>
      <LeadDrawer account={selected} open={!!selected} onOpenChange={(open) => !open && setSelected(null)} onLogCall={(account) => { setSelected(null); setCalling(account); }} />
      <LogCallSheet account={calling} open={!!calling} onOpenChange={(open) => !open && setCalling(null)} />
    </div>
  );
}
