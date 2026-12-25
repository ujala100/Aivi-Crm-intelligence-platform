import crypto from "node:crypto";
import pg from "pg";

const { DATABASE_URL, CONFIG_ENCRYPTION_KEY } = process.env;
if (!DATABASE_URL.includes("127.0.0.1")) throw new Error("Local database only");

const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();

// Read the test secret saved by fake-dialer.mjs
const name = "dialer.webhook_secret";
const e = (await db.query("SELECT config_value FROM crm_config WHERE config_key = $1", [name])).rows[0].config_value;
const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(CONFIG_ENCRYPTION_KEY, "base64"), Buffer.from(e.iv, "base64"));
d.setAAD(Buffer.from(name));
d.setAuthTag(Buffer.from(e.tag, "base64"));
const secret = Buffer.concat([d.update(Buffer.from(e.ct, "base64")), d.final()]).toString();

async function send(label, extra, ageSec = 0) {
  const body = JSON.stringify({
    provider: "custom", event_type: "call.completed",
    external_call_id: `${label}_${Date.now()}`, rep_uid: "agent-test",
    status: "answered", duration_sec: 60, timestamp: new Date().toISOString(),
    ...extra
  });
  const ts = String(Math.floor(Date.now() / 1000) - ageSec);
  const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const res = await fetch("http://127.0.0.1:8010/api/crm/webhooks/dialer", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-AIVI-Timestamp": ts, "X-AIVI-Signature": sig },
    body
  });
  const json = await res.json();
  console.log(label, res.status, json.data?.status ?? json.error?.code);
}

await send("inbound", { direction: "inbound", from_phone: "+919123456789", to_phone: "+918000000000" });
await send("unknown", { direction: "outbound", to_phone: "+919000000000" });
await send("old", { direction: "outbound", to_phone: "+919123456789" }, 3600);
await db.end();
