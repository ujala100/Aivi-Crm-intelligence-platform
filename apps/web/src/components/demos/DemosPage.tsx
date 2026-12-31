import { useMemo, useState } from "react";
import { CalendarDaysIcon, CopyIcon, ExternalLinkIcon, PhoneCallIcon, VideoIcon } from "lucide-react";
import { Link } from "react-router";
import { STAGES } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { LeadDrawer } from "@/components/pipeline/LeadDrawer";
import { formatInr, formatPlanName, formatRep } from "@/components/pipeline/format";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { NO_LEAD_FILTERS } from "@/components/pipeline/leadFilters";
import { useLeadsPage } from "@/components/pipeline/useLeadsPage";
import { LogCallSheet } from "@/components/calls/LogCallSheet";
import type { Account } from "@/components/pipeline/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

const FILTERS = NO_LEAD_FILTERS;
const PAGE_SIZE = 200;
const todayInIst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const scheduledDate = (account: Account) => account.demo_scheduled_at ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(account.demo_scheduled_at)) : "";
const dateTimeLabel = (value: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));

export function DemosPage() {
  const workspace = useCurrentWorkspace();
  const sample = isSampleMode();
  const data = useLeadsPage(workspace, FILTERS, 1, PAGE_SIZE);
  const accounts = data.accounts ?? [];
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);
  const [callingAccount, setCallingAccount] = useState<Account | null>(null);
  const day = todayInIst();
  const demos = useMemo(() => accounts.filter((account) => account.stage === 5 && account.demo_scheduled_at), [accounts]);
  const upcoming = demos.filter((account) => scheduledDate(account) >= day);
  const followUp = demos.filter((account) => scheduledDate(account) < day);
  const unscheduled = accounts.filter((account) => account.stage === 3 || account.stage === 4);
  const repNames = data.repNames;
  const noun = WORKSPACE_LABELS[workspace].accountNoun.toLowerCase();

  const copyLink = async (account: Account) => {
    if (!account.demo_link) return;
    try {
      await navigator.clipboard?.writeText(account.demo_link);
      toast.success(`Meeting link copied · ${account.name}`);
    } catch {
      toast.error("The meeting link could not be copied.");
    }
  };

  const renderList = (title: string, subtitle: string, items: Account[], scheduled: boolean) => <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"><header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4"><div><h2 className="font-semibold">{title}</h2><p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p></div><Badge variant="neutral" className="tabular-nums">{items.length}</Badge></header>{!items.length ? <div className="p-8 text-center text-sm text-muted-foreground">No {WORKSPACE_LABELS[workspace].accountNoun.toLowerCase()}s in this list.</div> : <div className="divide-y divide-border">{items.map((account) => {
      const start = account.demo_scheduled_at;
      return <article key={account.account_id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => setDrawerAccount(account)} className="truncate text-left text-sm font-semibold text-foreground hover:text-primary hover:underline">{account.name}{scheduled ? " · demo" : ""}</button><Badge variant={scheduled ? "green" : "blue"}>{scheduled ? "Scheduled demo" : (STAGES[account.stage]?.labels[workspace] ?? "Demo follow-up")}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{account.primary_contact_name ?? "Contact not listed"} · {formatRep(repNames, account.assigned_rep_uid)} · {formatInr(Number(account.deal_value_inr))} · {formatPlanName(workspace, account.pricing_slab)}</p><div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5 font-medium text-foreground"><CalendarDaysIcon className="size-3.5 text-primary" />{scheduled && start ? `${dateTimeLabel(start)} IST` : `Waiting for a confirmed slot · ${account.city ?? "Location not listed"}`}</span><span className="inline-flex items-center gap-1.5 break-all text-primary"><VideoIcon className="size-3.5 shrink-0" />{account.demo_link ?? "Link not added yet"}</span></div></div><div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" asChild><Link to={`/${workspace}/meetings?new=demo&lead=${account.account_id}`}>{scheduled ? "Reschedule" : "Schedule"}</Link></Button>{scheduled && <Button size="sm" variant="outline" disabled title="TODO(api): demo completion fields are not available">Complete demo</Button>}{account.demo_link && <><Button size="sm" variant="outline" onClick={() => void copyLink(account)}><CopyIcon className="size-3.5" />Copy link</Button><Button size="sm" variant="outline" asChild><a href={account.demo_link} target="_blank" rel="noreferrer"><ExternalLinkIcon className="size-3.5" />Join</a></Button></>}<Button size="sm" onClick={() => setCallingAccount(account)}><PhoneCallIcon className="size-3.5" />Log call</Button></div></article>;
    })}</div>}</section>;

  return <div className="space-y-5"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName} · Walkthroughs</p><h2 className="mt-1 text-3xl font-semibold tracking-tight">Demos</h2><p className="mt-1 text-sm text-muted-foreground">Track scheduled walkthroughs and follow-up for each {noun}.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to={`/${workspace}/meetings`}>Meetings</Link></Button><Button asChild><Link to={`/${workspace}/meetings?new=demo`}><CalendarDaysIcon />Schedule demo</Link></Button></div></header>
    {sample && <Badge variant="amber">Sample data · demos use sample account records</Badge>}
    {data.error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Demo records could not load. Refresh to try again.</div>}
    <section aria-label="Demo summary" className="grid gap-3 sm:grid-cols-2"><Card className="p-5"><p className="text-sm text-muted-foreground">Scheduled demos</p><p className="my-2 text-3xl font-semibold tabular-nums">{upcoming.length}</p><p className="text-xs text-muted-foreground">Upcoming or in progress</p></Card><Card className="p-5"><p className="text-sm text-muted-foreground">To be scheduled</p><p className="my-2 text-3xl font-semibold tabular-nums">{unscheduled.length}</p><p className="text-xs text-muted-foreground">Waiting for a confirmed slot</p></Card></section>
    {data.accounts === undefined && <div aria-busy="true" className="space-y-3"><Card className="h-32 animate-pulse bg-muted" /><Card className="h-32 animate-pulse bg-muted" /></div>}
    {data.accounts && <div className="space-y-4">{renderList("Demo follow-up", "Confirm attendance and record the outcome after each walkthrough.", followUp, true)}{renderList("Scheduled demos", "All times are in India Standard Time.", upcoming, true)}{renderList("To be scheduled", "Confirm the time and add a video link.", unscheduled, false)}</div>}
    {demos.length > 0 && <p className="text-xs text-muted-foreground">Demo completion details are not exposed by the current account API (TODO(api)).</p>}
    <LeadDrawer account={drawerAccount} workspace={workspace} onClose={() => setDrawerAccount(null)} />
    <LogCallSheet account={callingAccount} workspace={workspace} open={Boolean(callingAccount)} onOpenChange={(open) => { if (!open) setCallingAccount(null); }} onCallLogged={() => undefined} />
  </div>;
}
