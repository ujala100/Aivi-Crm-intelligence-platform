import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function StatusCard({ title, role, children }: { title: string; role?: "alert"; children?: ReactNode }) {
  return (
    <Card role={role} className="px-6 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

/** Shown instead of the page when nothing could be loaded. */
export function LoadError({ title, message, onRetry }: { title: string; message?: string; onRetry: () => void }) {
  return (
    <StatusCard role="alert" title={title}>
      {message && <p className="mt-1 text-sm text-muted-foreground">{message}</p>}
      <Button className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </StatusCard>
  );
}

export function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <StatusCard title="No leads match these filters">
      <Button variant="outline" className="mt-4" onClick={onClear}>
        Clear filters
      </Button>
    </StatusCard>
  );
}

export function NoLeads() {
  return <StatusCard title="No leads yet" />;
}

/** Shown when a refresh failed but older data is still on screen. */
export function RefreshError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
      <p className="text-destructive">Couldn’t refresh. {message}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
