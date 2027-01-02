import { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { getAllowedWorkspaces, isWorkspace } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { MessagePage } from "@/pages/MessagePage";
import { canSeeNavItem, DEFAULT_PAGE, NAV_ITEMS } from "./navigation";
import { Sidebar } from "./Sidebar";
import { RolePreview } from "./RolePreview";
import { TopBar } from "./TopBar";
import { CurrentWorkspaceContext } from "./useCurrentWorkspace";
import { CommandSearchDialog } from "./CommandSearchDialog";
import { AddLeadModal } from "@/components/modals/AddLeadModal";
import { GlassRibbon } from "./GlassRibbon";

/** Checks the workspace in the URL, then draws the sidebar and top bar around the page. */
export function AppShell() {
  const params = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useSignedInSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const signingOutRef = useRef(false);

  const pageId = pathname.split("/")[2] || DEFAULT_PAGE;
  const page = NAV_ITEMS.find((item) => item.id === pageId);
  const title = page?.label ?? "Page not found";

  useEffect(() => {
    document.title = `${title} · Revenue OS`;
  }, [title]);

  const workspace = params.workspace;
  if (!isWorkspace(workspace)) return <Navigate to="/" replace />;

  const handleSignOut = () => {
    // Leave the page too, so the next user doesn't land on this user's screen.
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    void signOut()
      .then(() => navigate("/", { replace: true }))
      .catch(() => { signingOutRef.current = false; });
  };

  const fallbackWorkspace = getAllowedWorkspaces(user)[0];
  if (!getAllowedWorkspaces(user).includes(workspace)) {
    return (
      <main className="grid min-h-dvh place-items-center bg-page-glow">
        <MessagePage
          title="You don’t have access to this workspace"
          message="Ask an admin if you need it."
          link={fallbackWorkspace && { to: `/${fallbackWorkspace}/${DEFAULT_PAGE}`, label: "Go to your workspace" }}
        />
      </main>
    );
  }

  const canSeePage = !page || canSeeNavItem(page, user.role);
  const sidebarProps = {
    workspace,
    // Don't carry an unknown page into the other workspace.
    pageId: page && canSeePage ? page.id : DEFAULT_PAGE,
    onSignOut: handleSignOut
  };

  return (
    <CurrentWorkspaceContext value={workspace}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="workspace-scene app-ambient-bg flex min-h-dvh" data-login="false">
        <div className="crm-ribbon" aria-hidden="true"><GlassRibbon ambient /></div>
        <aside className="crm-sidebar sticky top-0 hidden h-dvh shrink-0 lg:block">
          <Sidebar {...sidebarProps} />
        </aside>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent
            side="left"
            className="w-sidebar"
            onCloseAutoFocus={(event) => {
              // The button isn't a SheetTrigger, so return keyboard focus to it ourselves.
              event.preventDefault();
              menuButtonRef.current?.focus();
            }}
          >
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Switch workspace or open another page.</SheetDescription>
            <Sidebar {...sidebarProps} onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            workspace={workspace}
            title={title}
            primaryAction={page?.primaryAction ?? "add_account"}
            menuButtonRef={menuButtonRef}
            onOpenMenu={() => setMenuOpen(true)}
            onAddAccount={() => setAddAccountOpen(true)}
            onOpenCommand={() => setCommandOpen(true)}
          />
          {/* The key remounts the page on a workspace switch, so no state or data carries over. */}
          <main key={workspace} id="main" tabIndex={-1} className="flex-1 overflow-y-auto p-4 outline-none lg:p-7">
            {canSeePage ? (
              <RolePreview key={pathname} workspace={workspace}><Outlet /></RolePreview>
            ) : (
              <MessagePage title="This page is for admins" message="Ask an admin if you need something from it." />
            )}
          </main>
        </div>
        <CommandSearchDialog open={commandOpen} onOpenChange={setCommandOpen} workspace={workspace} />
        <AddLeadModal
  open={addAccountOpen}
  onOpenChange={setAddAccountOpen}
  workspace={workspace}
/>
      </div>
    </CurrentWorkspaceContext>
  );
}
