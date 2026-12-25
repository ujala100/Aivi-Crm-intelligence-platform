import crypto from "node:crypto";
import pg from "pg";

const { DATABASE_URL, CONFIG_ENCRYPTION_KEY } = process.env;
if (!DATABASE_URL.includes("127.0.0.1")) throw new Error("Local database only");

const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();

// Save an encrypted test secret
const secret = crypto.randomBytes(32).toString("hex");
const name = "dialer.webhook_secret";
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(CONFIG_ENCRYPTION_KEY, "base64"), iv);
cipher.setAAD(Buffer.from(name));
const ct = Buffer.concat([cipher.update(secret), cipher.final()]);
const envelope = { v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ct: ct.toString("base64") };
await db.query(
  `INSERT INTO crm_config (config_key, config_value, is_secret) VALUES ($1, $2, TRUE)
   ON CONFLICT (config_key) DO UPDATE SET config_value = $2`,
  [name, envelope]
);

// Test rep and lead
await db.query(`INSERT INTO crm_users (uid, email, full_name, role, dialer_agent_id)
  VALUES ('test-rep', 'test-rep@example.com', 'Test Rep', 'associate', 'agent-test')
  ON CONFLICT DO NOTHING`);
await db.query(`INSERT INTO crm_accounts (workspace, name, phone_normalized)
  SELECT 'campus', 'Test College', '9123456789'
  WHERE NOT EXISTS (SELECT 1 FROM crm_accounts WHERE phone_normalized = '9123456789')`);

const callId = `test_${Date.now()}`;

async function send(event, badSignature = false) {
  const body = JSON.stringify({
    provider: "custom", event_type: event, external_call_id: callId,
    rep_uid: "agent-test", to_phone: "+919123456789", direction: "outbound",
    status: "answered", duration_sec: event === "call.completed" ? 142 : 0,
    timestamp: new Date().toISOString()
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac("sha256", badSignature ? "wrong" : secret)
    .update(`${ts}.${body}`).digest("hex");
  const res = await fetch("http://127.0.0.1:8010/api/crm/webhooks/dialer", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-AIVI-Timestamp": ts, "X-AIVI-Signature": sig },
    body
  });
  const json = await res.json();
  console.log(event, res.status, json.data?.status ?? json.error?.code);
}

await send("call.ringing");
await send("call.answered");
await send("call.completed");
await send("call.completed");
await send("call.completed", true);

const { rows } = await db.query(
  "SELECT COUNT(*) AS logs, MAX(duration_sec) AS duration FROM crm_call_logs WHERE external_call_id = $1",
  [callId]
);
console.log(rows[0]);
await db.end();