import { useState, type RefObject, type SubmitEvent } from "react";
import type { Workspace } from "@aivi/shared";
import { BellIcon, MenuIcon, PhoneCallIcon, PlusIcon, SearchIcon, UploadIcon } from "lucide-react";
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
import { AddLeadModal } from "@/components/modals/AddLeadModal";

interface TopBarProps {
  workspace: Workspace;
  title: string;
  primaryAction: NonNullable<NavItem["primaryAction"]>;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onOpenMenu: () => void;
}

export function TopBar({ workspace, title, primaryAction, menuButtonRef, onOpenMenu }: TopBarProps) {
  const { user } = useSignedInSession();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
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
    <>
    <header className="flex min-h-topbar flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 md:flex-nowrap lg:px-7 lg:py-0">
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
      <h1 className="min-w-0 truncate text-lg font-semibold md:min-w-32 lg:min-w-44 lg:text-xl">{title}</h1>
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
          className="pl-9"
        />
      </form>
      <div className="ml-auto flex shrink-0 items-center gap-2">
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
        <span
  title={primaryAction !== "add_account" ? "Coming soon" : undefined}
  tabIndex={primaryAction !== "add_account" ? 0 : undefined}
>
  <Button
    disabled={primaryAction !== "add_account"}
    onClick={() => setIsAddLeadOpen(true)}
    aria-label={action.label}
    className="px-2.5 sm:px-4"
  >
    <action.icon />
    <span className="hidden sm:inline">{action.label}</span>
  </Button>
</span>
        <span
          role="img"
          aria-label={`Signed in as ${user.fullName}`}
          className="hidden size-9 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground sm:grid"
        >
          {getInitials(user.fullName)}
        </span>
      </div>
    </header>
     <AddLeadModal
      open={isAddLeadOpen}
      onOpenChange={setIsAddLeadOpen}
      workspace={workspace}
    />
  </>
  );
}
