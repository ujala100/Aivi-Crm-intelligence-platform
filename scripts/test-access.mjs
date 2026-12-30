import crypto from "node:crypto";
import pg from "pg";

const env = process.env;
if (!env.DATABASE_URL.includes("127.0.0.1")) throw new Error("Local database only");
const apiKey = env.FIREBASE_WEB_API_KEY || env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY;
const login = await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: env.TEST_EMAIL, password: env.TEST_PASSWORD, returnSecureToken: true })
})).json();
if (!login.idToken) throw new Error(`Login failed: ${login.error?.message}`);

const base = "http://127.0.0.1:8010/api/crm";
const auth = { Authorization: `Bearer ${login.idToken}` };
const db = new pg.Client({ connectionString: env.DATABASE_URL });
await db.connect();

const name = "dialer.webhook_secret";
const e = (await db.query("SELECT config_value FROM crm_config WHERE config_key = $1", [name])).rows[0].config_value;
const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(env.CONFIG_ENCRYPTION_KEY, "base64"), Buffer.from(e.iv, "base64"));
d.setAAD(Buffer.from(name));
d.setAuthTag(Buffer.from(e.tag, "base64"));
const secret = Buffer.concat([d.update(Buffer.from(e.ct, "base64")), d.final()]).toString();

async function sendCall(repUid) {
  const body = JSON.stringify({
    provider: "custom", event_type: "call.completed", external_call_id: crypto.randomUUID(),
    rep_uid: repUid, to_phone: "+919123456789", direction: "outbound",
    status: "answered", duration_sec: 30, timestamp: new Date().toISOString()
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  const res = await fetch(`${base}/webhooks/dialer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-AIVI-Timestamp": ts, "X-AIVI-Signature": sig },
    body
  });
  console.log("webhook", res.status, (await res.json()).data?.status);
}

const stop = new AbortController();
try {
  await db.query("UPDATE crm_users SET role = 'associate' WHERE uid = $1", [login.localId]);

  for (const path of ["config/dialer", "webhooks/logs"]) {
    const res = await fetch(`${base}/${path}`, { headers: auth });
    console.log(path, res.status);
  }

  setTimeout(() => stop.abort(), 10000);
  const stream = await fetch(`${base}/events`, { headers: auth, signal: stop.signal });
  const reader = stream.body.getReader();
  await reader.read();

  await sendCall("agent-test");   // another rep
  await sendCall(login.localId);  // own call

  let text = "";
  try {
    while (!text.includes(login.localId)) {
      const { value, done } = await reader.read();
      if (done) break;
      text += Buffer.from(value).toString();
    }
  } catch {}
  console.log("own event received:", text.includes(login.localId));
  console.log("other rep event hidden:", !text.includes("test-rep"));
} finally {
  stop.abort();
  await db.query("UPDATE crm_users SET role = 'admin' WHERE uid = $1", [login.localId]);
  await db.end();
}
