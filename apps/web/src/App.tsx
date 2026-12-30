import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_PAGE } from "@/components/layout/navigation";
import { LeadsPage } from "@/components/pipeline/LeadsPage";
import { PipelinePage } from "@/components/pipeline/PipelinePage";
import { TodayPage } from "@/components/today/TodayPage";
import { MeetingsPage } from "@/components/meetings/MeetingsPage";
import { DemosPage } from "@/components/demos/DemosPage";
import { PlaybookPage } from "@/components/playbook/PlaybookPage";
import { CallsPage } from "@/components/calls/CallsPage";
import { DealsPage } from "@/components/deals/DealsPage";
import { AttendancePage } from "@/components/attendance/AttendancePage";
import { TeamPage } from "@/components/team/TeamPage";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import { getAllowedWorkspaces } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { SessionProvider } from "@/lib/SessionProvider";
import { UserQueryProvider } from "@/lib/UserQueryProvider";
import { MessagePage } from "@/pages/MessagePage";
import { lazy, Suspense } from "react";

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
      <Route index element={<HomeRedirect />} />
      <Route path="/:workspace" element={<AppShell />}>
        <Route index element={<Navigate to={DEFAULT_PAGE} replace />} />
        {/* To add your page, put <Route path="your-id" element={<YourPage />} /> here. */}
        <Route path="leads" element={<LeadsPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="demos" element={<DemosPage />} />
        <Route path="playbook" element={<PlaybookPage />} />
        <Route path="calls" element={<CallsPage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="teams" element={<TeamPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
  path="dashboard"
  element={
    <Suspense fallback={<p>Loading dashboard...</p>}>
      <DashboardPage />
    </Suspense>
  }
/>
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
    <SessionProvider>
      <UserQueryProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        <Toaster />
      </UserQueryProvider>
    </SessionProvider>
  );
}
