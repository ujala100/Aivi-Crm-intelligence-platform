import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SearchIcon, UsersIcon } from "lucide-react";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { useApiClient } from "@/lib/apiClient";

interface TeamMember { uid: string; fullName: string; role: string; assignedProducts: string[]; }
interface TeamResponse { users: TeamMember[]; }

export function TeamPage() {
  const workspace = useCurrentWorkspace();
  const api = useApiClient();
  const [search, setSearch] = useState("");
  const query = useQuery({ queryKey: ["team-roster", workspace], queryFn: async ({ signal }) => (await api.get<TeamResponse>("/users", { query: { workspace }, signal })).data });
  const members = useMemo(() => (query.data?.users ?? []).filter((member) => member.fullName.toLowerCase().includes(search.trim().toLowerCase())), [query.data, search]);
  return (
    <div className="space-y-5">
      <header><p className="text-sm text-muted-foreground">People and workspace access</p><h2 className="mt-1 text-2xl font-semibold">Teams</h2><p className="mt-1 text-sm text-muted-foreground">Manage the people who share this workspace.</p></header>
      <section className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-sm backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Workspace roster</h3><p className="mt-1 text-sm text-muted-foreground">Loaded from the signed-in CRM session.</p></div><label className="relative"><SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><input aria-label="Search team" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search team" className="h-10 rounded-full border border-border bg-background/60 pl-9 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label></div>
        {query.isPending ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading workspace roster…</p> : query.isError ? <div role="alert" className="mt-4 rounded-xl border border-destructive/20 bg-background/50 p-4 text-sm text-muted-foreground">Team members could not be loaded. <button type="button" className="font-medium text-primary underline" onClick={() => void query.refetch()}>Try again</button></div> : <div className="mt-4 divide-y divide-border/70">{members.map((member) => <article key={member.uid} className="flex items-center gap-3 py-4"><span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary"><UsersIcon className="size-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{member.fullName}</p><p className="mt-1 text-xs text-muted-foreground">{member.assignedProducts.includes(workspace) ? "Workspace member" : "Shared admin"}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium capitalize text-secondary-foreground">{member.role.replaceAll("_", " ")}</span></article>)}{!members.length && <p className="py-8 text-center text-sm text-muted-foreground">No matching team members.</p>}</div>}
      </section>
    </div>
  );
}
