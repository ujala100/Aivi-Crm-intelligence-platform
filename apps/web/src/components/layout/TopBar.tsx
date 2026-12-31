import { useState, type RefObject, type SubmitEvent } from "react";
import type { Workspace } from "@aivi/shared";
import { BellIcon, ChevronDownIcon, MenuIcon, PhoneCallIcon, PlusIcon, SearchIcon, UploadIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getInitials } from "@/lib/initials";
import { useSignedInSession } from "@/lib/session";
import type { NavItem } from "./navigation";
import { WORKSPACE_LABELS } from "./workspaceLabels";

interface TopBarProps {
  workspace: Workspace;
  title: string;
  primaryAction: NonNullable<NavItem["primaryAction"]>;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onOpenMenu: () => void;
  onAddAccount: () => void;
  onOpenCommand: () => void;
}

export function TopBar({ workspace, title, primaryAction, menuButtonRef, onOpenMenu, onAddAccount, onOpenCommand }: TopBarProps) {
  const { user } = useSignedInSession();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const labels = WORKSPACE_LABELS[workspace];
  const action = {
    add_account: { label: labels.addAccount, icon: PlusIcon },
    log_call: { label: "Log Call", icon: PhoneCallIcon },
    upload_agreement: { label: labels.uploadAgreement, icon: UploadIcon }
  }[primaryAction];

  const handleSearch = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = search.trim();
    void navigate(`/${workspace}/leads${query ? `?${new URLSearchParams({ q: query }).toString()}` : ""}`);
  };

  return (
    <header className="crm-header relative z-10 flex min-h-topbar flex-wrap items-center gap-3 border px-3 py-2.5 sm:px-4 lg:flex-nowrap lg:px-5">
      <Button ref={menuButtonRef} variant="ghost" size="icon" className="-ml-1 lg:hidden" aria-label="Open menu" onClick={onOpenMenu}><MenuIcon className="size-5" /></Button>
      <div className="min-w-0 shrink-0">
        <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <span className="truncate">{workspace === "campus" ? "AIVI Campus OS" : "HackMyWebsite.io"}</span>
          <ChevronDownIcon className="size-3.5 shrink-0" aria-hidden />
          <span aria-hidden className="px-1">›</span>
          <h1 className="max-w-28 truncate text-xs font-semibold text-foreground sm:max-w-40">{title}</h1>
        </div>
      </div>
      <form role="search" onSubmit={handleSearch} className="order-last w-full md:order-none md:flex-1">
        <div className="relative mx-auto max-w-xl">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} aria-label="Search leads" placeholder="Search..." className="h-10 w-full rounded-full border border-border bg-card/75 pl-9 pr-14 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30" />
          <button type="button" onClick={onOpenCommand} aria-label="Open quick search" className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md border border-border bg-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">⌘K</button>
        </div>
      </form>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full text-muted-foreground" aria-label="Notifications"><BellIcon /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuLabel className="font-normal text-muted-foreground">Notifications aren’t connected yet</DropdownMenuLabel></DropdownMenuContent>
        </DropdownMenu>
        <Button disabled={primaryAction !== "add_account"} onClick={onAddAccount} title={primaryAction === "add_account" ? undefined : "Coming soon"} aria-label={action.label} className="h-9 rounded-full bg-primary px-3 text-xs sm:px-4 sm:text-sm"><action.icon /><span className="hidden sm:inline">{action.label}</span></Button>
        <span role="img" aria-label={`Signed in as ${user.fullName}`} className="grid size-9 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">{getInitials(user.fullName)}</span>
      </div>
    </header>
  );
}
