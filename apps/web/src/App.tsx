import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_PAGE, NAV_ITEMS } from "@/components/layout/navigation";
import { DialerSettings } from "@/components/dialer/DialerSettings";
import { LeadsPage } from "@/components/pipeline/LeadsPage";
import { PipelinePage } from "@/components/pipeline/PipelinePage";
import { TodayPage } from "@/components/today/TodayPage";
import { MeetingsPage } from "@/components/meetings/MeetingsPage";
import { DemosPage } from "@/components/demos/DemosPage";
import { PlaybookPage } from "@/components/playbook/PlaybookPage";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import { getAllowedWorkspaces } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { SessionProvider } from "@/lib/SessionProvider";
import { UserQueryProvider } from "@/lib/UserQueryProvider";
import { MessagePage } from "@/pages/MessagePage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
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
        <Route path="settings" element={<DialerSettings />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="demos" element={<DemosPage />} />
        <Route path="playbook" element={<PlaybookPage />} />
        <Route
  path="dashboard"
  element={
    <Suspense fallback={<p>Loading dashboard...</p>}>
      <DashboardPage />
    </Suspense>
  }
/>
        {NAV_ITEMS.map((item) => (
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
