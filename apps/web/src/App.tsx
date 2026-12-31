import { useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_PAGE, NAV_ITEMS } from "@/components/layout/navigation";
import { LeadsPage } from "@/components/pipeline/LeadsPage";
import { PipelinePage } from "@/components/pipeline/PipelinePage";
import { TodayPage } from "@/components/today/TodayPage";
import { CallsPage } from "@/components/calls/CallsPage";
import { MeetingsPage } from "@/components/meetings/MeetingsPage";
import { DemosPage } from "@/components/demos/DemosPage";
import { DealsPage } from "@/components/deals/DealsPage";
import { AttendancePage } from "@/components/attendance/AttendancePage";
import { PlaybookPage } from "@/components/playbook/PlaybookPage";
import { TeamPage } from "@/components/team/TeamPage";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import { getAllowedWorkspaces } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { SessionProvider } from "@/lib/SessionProvider";
import { UserQueryProvider } from "@/lib/UserQueryProvider";
import { MessagePage } from "@/pages/MessagePage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { lazy, Suspense } from "react";
import { LandingPage } from "@/pages/LandingPage";

function WorkspaceContent() {
  // AppRoutes is also embedded by the test harness, which already supplies a
  // user-scoped query client. The real app creates it after session verification.
  const queryClient = useContext(QueryClientContext);
  return queryClient ? <AppShell /> : <UserQueryProvider><AppShell /></UserQueryProvider>;
}

const DashboardPage = lazy(() =>
  import("@/components/dashboard/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);

function HomeRedirect() {
  const { user, signOut } = useSignedInSession();
  const workspace = getAllowedWorkspaces(user)[0];
  if (workspace) return <Navigate to={`/${workspace}/${DEFAULT_PAGE}`} replace />;
  return (
    <main className="grid min-h-dvh place-items-center bg-page-glow">
      <MessagePage title="No workspace yet" message="Ask an admin to give you access to a product.">
        <Button variant="outline" className="mt-3" onClick={() => void signOut()}>
          Sign out
        </Button>
      </MessagePage>
    </main>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/landing" element={<LandingPage />} />
      <Route path="/login" element={<SessionProvider><HomeRedirect /></SessionProvider>} />
      <Route path="/" element={<SessionProvider signedOutElement={<LandingPage />}><HomeRedirect /></SessionProvider>} />
      <Route
        path="/:workspace"
        element={<SessionProvider><WorkspaceContent /></SessionProvider>}
      >
        <Route index element={<Navigate to={DEFAULT_PAGE} replace />} />
        {/* To add your page, put <Route path="your-id" element={<YourPage />} /> here. */}
        <Route path="leads" element={<LeadsPage />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="calls" element={<CallsPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="demos" element={<DemosPage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="playbook" element={<PlaybookPage />} />
        <Route path="teams" element={<TeamPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route
  path="dashboard"
  element={
    <Suspense fallback={<p>Loading dashboard...</p>}>
      <DashboardPage />
    </Suspense>
  }
/>
        {NAV_ITEMS.filter((item) => item.id !== "today" && item.id !== "calls" && item.id !== "meetings" && item.id !== "demos" && item.id !== "deals" && item.id !== "attendance" && item.id !== "playbook" && item.id !== "teams").map((item) => (
          <Route key={item.id} path={item.id} element={<PlaceholderPage item={item} />} />
        ))}
        <Route
          path="*"
          element={<MessagePage title="Page not found" message="Choose a page from the menu." />}
        />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
      <Toaster />
    </BrowserRouter>
  );
}
