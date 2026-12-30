import { useState, type RefObject, type SubmitEvent } from "react";
import type { Workspace } from "@aivi/shared";
import { BellIcon, CommandIcon, MenuIcon, PhoneCallIcon, PlusIcon, SearchIcon, UploadIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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
  onOpenSearch: () => void;
}

export function TopBar({ workspace, title, primaryAction, menuButtonRef, onOpenMenu, onOpenSearch }: TopBarProps) {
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
  const handlePrimaryAction = () => {
    const destination = primaryAction === "log_call" ? "calls" : primaryAction === "upload_agreement" ? "deals" : "leads";
    void navigate(`/${workspace}/${destination}`);
  };

  return (
    <header className="mx-3 mt-3 flex min-h-topbar flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border/60 bg-card/75 px-4 py-3 shadow-lg shadow-primary/5 backdrop-blur-xl md:flex-nowrap lg:px-6">
      <Button
        ref={menuButtonRef}
        variant="ghost"
        size="icon"
        className="-ml-2 lg:hidden"
        aria-label="Open menu"
        onClick={onOpenMenu}
      >
        <MenuIcon className="size-5" />
      </Button>
      <div className="min-w-0 md:min-w-32 lg:min-w-44">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Workspace · {title}</p>
        <h1 className="truncate text-lg font-semibold leading-tight lg:text-xl">{title}</h1>
      </div>
      <form role="search" onSubmit={handleSearch} className="relative order-last w-full md:order-none md:flex-1">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={120}
          aria-label="Search leads"
          placeholder="Search leads"
          className="rounded-full bg-background/60 pl-9"
        />
      </form>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Search pages" title="Search pages (Ctrl+K)" onClick={onOpenSearch} className="rounded-full bg-background/50"><CommandIcon className="size-4" /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="rounded-full" aria-label="Notifications">
              <BellIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="font-normal text-muted-foreground">
              Notifications aren’t connected yet
            </DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button type="button" onClick={handlePrimaryAction} aria-label={action.label} className="rounded-full px-2.5 shadow-md shadow-primary/15 sm:px-4">
          <action.icon />
          <span className="hidden sm:inline">{action.label}</span>
        </Button>
        <span
          role="img"
          aria-label={`Signed in as ${user.fullName}`}
          className="hidden size-9 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground sm:grid"
        >
          {getInitials(user.fullName)}
        </span>
      </div>
    </header>
  );
}
