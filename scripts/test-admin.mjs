import crypto from "node:crypto";
import pg from "pg";

const env = process.env;
if (!env.DATABASE_URL?.includes("127.0.0.1")) throw new Error("Local database only");
if (!env.TEST_EMAIL || !env.TEST_PASSWORD) throw new Error("Set TEST_EMAIL and TEST_PASSWORD");
const apiKey = env.FIREBASE_WEB_API_KEY || env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY;
if (!apiKey) throw new Error("No Firebase web API key in .env");

const login = await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: env.TEST_EMAIL, password: env.TEST_PASSWORD, returnSecureToken: true })
})).json();
if (!login.idToken) throw new Error(`Login failed: ${login.error?.message}`);

const db = new pg.Client({ connectionString: env.DATABASE_URL });
await db.connect();
await db.query(
  `INSERT INTO crm_users (uid, email, full_name, role) VALUES ($1, $2, 'Test Admin', 'admin')
   ON CONFLICT (uid) DO UPDATE SET role = 'admin', is_active = TRUE`,
  [login.localId, env.TEST_EMAIL]
);
await db.end();

const base = "http://127.0.0.1:8010/api/crm";
const auth = { Authorization: `Bearer ${login.idToken}` };
const secret = crypto.randomBytes(32).toString("hex");

const put = await fetch(`${base}/config/dialer`, {
  method: "PUT",
  headers: { ...auth, "Content-Type": "application/json" },
  body: JSON.stringify({ secret })
});
console.log("PUT config", put.status);

const get = await fetch(`${base}/config/dialer`, { headers: auth });
const getText = await get.text();
console.log("GET config", get.status, "secret hidden:", !getText.includes(secret));

const stop = new AbortController();
setTimeout(() => stop.abort(), 10000);
const stream = await fetch(`${base}/events`, { headers: auth, signal: stop.signal });
console.log("SSE", stream.status);
const reader = stream.body.getReader();
await reader.read();

const body = JSON.stringify({
  provider: "custom", event_type: "call.completed", external_call_id: `sse_${Date.now()}`,
  rep_uid: "agent-test", to_phone: "+919123456789", direction: "outbound",
  status: "answered", duration_sec: 30, timestamp: new Date().toISOString()
});
const ts = String(Math.floor(Date.now() / 1000));
const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
const hook = await fetch(`${base}/webhooks/dialer`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-AIVI-Timestamp": ts, "X-AIVI-Signature": sig },
  body
});
console.log("webhook", hook.status);

let text = "";
try {
  while (!text.includes("call.logged")) {
    const { value, done } = await reader.read();
    if (done) break;
    text += Buffer.from(value).toString();
  }
} catch {}
console.log("live event received:", text.includes("call.logged"));

const logs = await fetch(`${base}/webhooks/logs?needs_triage=true`, { headers: auth });
const json = await logs.json();
console.log("GET logs", logs.status, "items:", json.data?.items?.length);
stop.abort();
