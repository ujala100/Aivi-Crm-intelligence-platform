import { useEffect, useState, type ReactNode } from "react";
import { isStageCode, type Workspace } from "@aivi/shared";
import { isAdminRole, getAllowedWorkspaces, type SessionUser } from "@/lib/access";
import { useApiClient, type ApiClient } from "@/lib/apiClient";
import { useSignedInSession } from "@/lib/session";
import { Button } from "@/components/ui/button";

type Member = Omit<SessionUser, "email">;
type Lead = { account_id: string; workspace: Workspace; name: string; stage: number; assigned_rep_uid: string | null };
type Snapshot = { users: readonly Member[]; accounts: Lead[] };

// No simulation state enters the session, query cache, request headers or storage.
async function readSnapshot(api: ApiClient, workspace: Workspace, actor: SessionUser, signal: AbortSignal): Promise<Snapshot> {
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true") {
    const { MOCK_USERS } = await import("@/mocks/mockUsers");
    const { fetchSampleAccounts } = await import("@/mocks/sampleAccounts");
    return { users: MOCK_USERS, accounts: await fetchSampleAccounts(actor, workspace, 0) };
  }
  const { data } = await api.get<{ users: Member[] }>("/users", { query: { workspace }, signal });
  const accounts = new Map<string, Lead>();
  let page = 1;
  for (;;) {
    const result = await api.get<{ accounts: Lead[] }>("/accounts", { query: { workspace, page, limit: 200 }, signal });
    for (const {account_id, name, stage, assigned_rep_uid, workspace: product} of result.data.accounts) {
      if (product === workspace && isStageCode(stage)) {
        accounts.set(account_id, { account_id, name, stage, assigned_rep_uid, workspace });
      }
    }
    if (page >= (result.meta.pagination?.totalPages ?? 1)) break;
    page++;
  }
  return { users: data.users, accounts: [...accounts.values()] };
}

type Props = { workspace: Workspace; children: ReactNode };

export function RolePreview({ workspace, children }: Props) {
  const { user } = useSignedInSession();
  if (!isAdminRole(user.role) || !getAllowedWorkspaces(user).includes(workspace)) return <>{children}</>;
  return <AdminPreview key={JSON.stringify([user.uid, user.role, workspace, user.assignedProducts])}
    workspace={workspace}>{children}</AdminPreview>;
}

function AdminPreview({ workspace, children }: Props) {
  const api = useApiClient();
  const { user } = useSignedInSession();
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [uid, setUid] = useState("");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    readSnapshot(api, workspace, user, controller.signal).then(result => {
      if (!controller.signal.aborted) setSnapshot(result);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, workspace, user, api]);

  if (!open) return <>
    <Button variant="outline" className="mb-4" onClick={() => setOpen(true)}>Preview associate view</Button>
    {children}
  </>;
  const reps = snapshot?.users.filter(rep => rep.role === "associate" && rep.uid &&
    rep.assignedProducts.includes(workspace)) ?? [];
  const selected = reps.find(rep => rep.uid === uid);
  const leads = selected ? snapshot!.accounts.filter(lead => lead.workspace === workspace &&
    (lead.assigned_rep_uid === selected.uid || (lead.stage === 1 && lead.assigned_rep_uid === null))) : [];
  return <section aria-label="Associate preview" className="space-y-4 rounded-lg border bg-background p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">Associate preview · Read only</h2>
      <Button variant="outline" onClick={() => {
        setOpen(false); setSnapshot(null); setUid(""); setFailed(false);
      }}>Exit preview</Button>
    </div>
    <p className="text-sm text-muted-foreground">Snapshot of this workspace. You remain signed in as {user.fullName}.</p>
    {failed ? <p role="alert">Could not load the preview. Exit and try again.</p>
      : !snapshot ? <p role="status">Loading preview…</p>
      : !reps.length ? <p>No active associates in this workspace.</p>
      : <label>Associate <select className="rounded border bg-background p-2" value={uid} onChange={e => setUid(e.target.value)}>
        <option value="">Choose an associate</option>
        {reps.map(rep => <option key={rep.uid} value={rep.uid}>{rep.fullName}</option>)}
      </select></label>}
    {selected && <>
      <p>{leads.length} visible leads</p>
      <ul className="divide-y">{leads.map(lead => <li key={lead.account_id} className="flex justify-between gap-4 py-2">
        <span>{lead.name}</span><span>Stage {lead.stage} · {lead.assigned_rep_uid === null ? "Open pool" : "Assigned"}</span>
      </li>)}</ul>
    </>}
  </section>;
}
