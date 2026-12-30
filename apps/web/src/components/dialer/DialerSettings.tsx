import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { isAdminRole } from "@/lib/access";
import { useApiClient } from "@/lib/apiClient";
import { useSignedInSession } from "@/lib/session";

interface DialerConfig {
  receiverUrl: string;
  configured: boolean;
  updatedAt: string | null;
}

interface LogPage {
  items: {
    id: string;
    provider: string;
    event_type: string;
    status: string;
    error_message: string | null;
    received_at: string;
  }[];
  pageSize: number;
}

export function DialerSettings() {
  const { user } = useSignedInSession();
  if (!isAdminRole(user.role)) return <p className="p-6">Only admins can see dialer settings.</p>;
  return <DialerPanel />;
}

function DialerPanel() {
  const api = useApiClient();
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [show, setShow] = useState(false);
  const [page, setPage] = useState(1);
  const [triageOnly, setTriageOnly] = useState(false);

  const config = useQuery({
    queryKey: ["dialer", user.uid, "config"],
    queryFn: async () => (await api.get<DialerConfig>("/config/dialer")).data
  });
  const logs = useQuery({
    queryKey: ["dialer", user.uid, "logs", page, triageOnly],
    queryFn: async () =>
      (await api.get<LogPage>("/webhooks/logs", { query: { page, needs_triage: triageOnly } })).data
  });

  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    setSecret(Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
    setMessage("Copy this secret to your dialer before saving.");
  }

  async function save() {
    setSaving(true);
    try {
      await api.put("/config/dialer", { secret });
      setSecret("");
      setMessage("Secret saved. The old secret no longer works.");
      await queryClient.invalidateQueries({ queryKey: ["dialer", user.uid, "config"] });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the secret.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 p-4 text-sm">
      <section className="space-y-2">
        <h2 className="text-base font-semibold">Dialer settings</h2>
        {config.error && <p role="alert" className="text-destructive">{config.error.message}</p>}
        {config.data && (
          <>
            <p className="break-all">Receiver URL: <code>{config.data.receiverUrl}</code></p>
            <p>Secret: {config.data.configured ? "set (hidden)" : "not set"}</p>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="New secret"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            className="min-w-64 flex-1 rounded-md border px-3 py-1.5"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="At least 32 characters"
          />
          <Button variant="outline" onClick={generate}>Generate</Button>
          <Button variant="outline" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</Button>
          <Button
            variant="outline"
            disabled={!secret}
            onClick={() =>
              void navigator.clipboard.writeText(secret).then(
                () => setMessage("Secret copied."),
                () => setMessage("Could not copy. Show the secret and copy it by hand.")
              )
            }
          >
            Copy
          </Button>
          <Button onClick={() => void save()} disabled={saving || secret.trim().length < 32}>
            Save secret
          </Button>
        </div>
        <p role="status">{message}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Webhook logs</h2>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={triageOnly}
            onChange={(event) => {
              setTriageOnly(event.target.checked);
              setPage(1);
            }}
          />
          Needs triage only
        </label>
        {logs.error && <p role="alert" className="text-destructive">{logs.error.message}</p>}
        {logs.isPending && <p>Loading logs…</p>}
        {logs.data?.items.length === 0 && <p>No logs found.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr><th>Received</th><th>Provider</th><th>Event</th><th>Status</th><th>Note</th></tr>
            </thead>
            <tbody>
              {logs.data?.items.map((log) => (
                <tr key={log.id} className="border-t">
                  <td>{new Date(log.received_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                  <td>{log.provider}</td>
                  <td>{log.event_type}</td>
                  <td>{log.status}</td>
                  <td>{log.error_message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={!logs.data || logs.data.items.length < logs.data.pageSize}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </section>
    </div>
  );
}
