// Offline policy only. Never read process.env or resolve a driver here.
import { isDeepStrictEqual, types } from "node:util";

/** @typedef {{cluster:string,hba:string}} Pins */
/** @typedef {{target:string,source:string,inheritedNames:readonly string[],env:Record<string,string>}} Target */
/** @typedef {Pins & {pid:number,service:number,parent:number,ip4:number,ip6:number,created:string,started:string}} Instance */
/** @typedef {{db:string,who:string,effective:string,addr:string,port:number,ver:string,standby:boolean,ro:string,started:string,backendPid:number,superuser:boolean,createdb:boolean,createrole:boolean,replication:boolean,bypassrls:boolean,hasMembership:boolean,login:boolean,inherit:boolean,searchPath:string,schemas:string,temp:boolean}} Session */
// Stable, non-sensitive checkpoint categories. Never interpolate input or causes.
export const codes = /** @type {const} */ ([
  "commit-unknown","result","selection","environment","overrides","key","target","policy","drift","cluster","process",
  "listeners","timestamp","instance","database","identity","privileges","endpoint","server",
  "backend","mode","adapter","snapshot","acquire","probe","runtime","work","query","client",
  "transaction","revoked","pending","overlap","closed","release","removal","shutdown",
  "snapshot-timeout","acquire-timeout","identity-timeout","work-timeout","query-timeout",
  "cleanup-timeout","shutdown-timeout","uncertain"
]);
Object.freeze(codes);
/** @typedef {typeof codes[number]} Code */
export class GuardError extends Error {
  /** @param {Code} code @param {readonly Code[]} [cleanup] */
  constructor(code, cleanup = []) {
    super("PostgreSQL test guard rejected " + (codes.includes(code) ? code : "adapter"));
    this.name = "GuardError";
    this.checkpoint = codes.includes(code) ? code : "adapter";
    this.cleanup = Object.freeze([...new Set(cleanup.filter(x => codes.includes(x)))]);
    this.stack = this.message;
    Object.freeze(this);
  }
}

/** @param {unknown} condition @param {Code} checkpoint */
export function requireCheck(condition, checkpoint) {
  if (!condition) throw new GuardError(checkpoint);
}

/** @param {unknown} value @param {string[]} keys @param {Code} code */
function exact(value, keys, code) {
  if (!value || typeof value !== "object" || types.isProxy(value) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(value)) ||
      Reflect.ownKeys(value).length !== keys.length) throw new GuardError(code);
  for (const k of keys) {
    const d = Object.getOwnPropertyDescriptor(value, k);
    requireCheck(d?.enumerable && Object.hasOwn(d, "value"), code);
  }
}

const ROLE = "aivi_test_app", DB = "aivi_crm_test", HOST = "127.0.0.1";
/** @param {Target} input */
export function validateTarget(input) {
  exact(input, ["target","source","inheritedNames","env"], "selection");
  const {target, source, inheritedNames, env} = input;
  requireCheck(target === "Test" && source === "apps/api/.env.test", "selection");
  requireCheck(!types.isProxy(inheritedNames) && Array.isArray(inheritedNames) &&
    Object.getPrototypeOf(inheritedNames) === Array.prototype &&
    Reflect.ownKeys(inheritedNames).length === inheritedNames.length + 1, "overrides");
  for (let i = 0; i < inheritedNames.length; i++) {
    const name = Object.getOwnPropertyDescriptor(inheritedNames, i)?.value;
    requireCheck(typeof name === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) &&
      !/^(PG|DATABASE_|DOTENV_|NODE_|NPM_CONFIG_NODE|API_|CONFIG_ENCRYPTION_KEY|FIREBASE_|GOOGLE_APPLICATION_CREDENTIALS|VITE_|TSX_|DEBUG$|TRUST_PROXY_HOPS|CORS_ALLOWED_ORIGINS|WEBHOOK_REPLAY_WINDOW_SEC)/i.test(name), "overrides");
  }
  const allowed = new Set(["NODE_ENV", "API_HOST", "API_PORT", "FIREBASE_PROJECT_ID",
    "CONFIG_ENCRYPTION_KEY", "DATABASE_URL", "PG_POOL_MAX", "PG_IDLE_TIMEOUT_MS",
    "PG_CONNECTION_TIMEOUT_MS", "CORS_ALLOWED_ORIGINS", "WEBHOOK_REPLAY_WINDOW_SEC", "TRUST_PROXY_HOPS"]);
  exact(env, [...allowed], "environment");
  requireCheck(env && Object.keys(env).length === allowed.size &&
    Object.keys(env).every(k => allowed.has(k) && typeof env[k] === "string"), "environment");
  for (const [name, min, max] of /** @type {const} */ ([
    ["PG_POOL_MAX", 1, 100], ["PG_IDLE_TIMEOUT_MS", 1000, 2147483647],
    ["PG_CONNECTION_TIMEOUT_MS", 500, 2147483647],
    ["TRUST_PROXY_HOPS", 0, 5], ["WEBHOOK_REPLAY_WINDOW_SEC", 30, 900]
  ])) {
    const value = env[name] ?? "";
    requireCheck(/^(0|[1-9][0-9]*)$/.test(value) && Number(value) >= min &&
      Number(value) <= max, "environment");
  }
  requireCheck(env.CORS_ALLOWED_ORIGINS?.split(",").every(origin =>
    ["http://127.0.0.1:5173", "http://localhost:5173"].includes(origin.trim())), "environment");
  requireCheck(env?.NODE_ENV === "test" && env.API_HOST === HOST && env.API_PORT === "8011" &&
    env.FIREBASE_PROJECT_ID === "health-only.invalid", "environment");
  const key = env.CONFIG_ENCRYPTION_KEY;
  requireCheck(typeof key === "string" && /^[A-Za-z0-9+/]{43}=$/.test(key) &&
    Buffer.from(key, "base64").toString("base64") === key, "key");

  // Match the reviewed launcher's fully percent-encoded password format.
  // Exact raw syntax excludes normalization, additional hosts and libpq options.
  const url = env.DATABASE_URL;
  const match = typeof url === "string" &&
    /^postgresql:\/\/aivi_test_app:((?:%[0-9A-F]{2})+)@127\.0\.0\.1:5432\/aivi_crm_test$/.exec(url);
  if (!match || !match[1]) throw new GuardError("target");
  try {
    requireCheck(!/[\x00\r\n]/.test(decodeURIComponent(match[1])), "target");
  } catch {
    throw new GuardError("target");
  }
}

/** @param {number} n */
function positive(n) {
  return Number.isSafeInteger(n) && n > 0;
}

/** @param {string} text */
function epoch(text) {
  requireCheck(typeof text === "string" && /^[1-9][0-9]*$/.test(text) &&
    positive(Number(text)), "timestamp");
  return Number(text);
}

// Consume the reviewed Snapshot.ps1 schema. The collector must also enforce
// running service, binary and data directory identity and exactly two listeners.
/** @param {Instance} m @param {Pins} pins */
export function validateInstance(m, pins) {
  validatePins(pins);
  exact(m, ["pid","service","parent","ip4","ip6","created","started","cluster","hba"], "instance");
  requireCheck(m.cluster === pins.cluster && m.hba === pins.hba, "cluster");
  requireCheck(positive(m.pid) && positive(m.service) && m.pid !== m.service &&
    m.parent === m.service && typeof m.created === "string" &&
    /^[1-9][0-9]{0,18}$/.test(m.created) && BigInt(m.created) <= 3155378975999999999n, "process");
  requireCheck(m.ip4 === m.pid && m.ip6 === m.pid, "listeners");
  epoch(m.started);
}

// Contract for the future identity reader. Read-only probe and writable
// runtime checks must both use the same leased client.
/** @param {Session} row @param {Instance} instance @param {"probe"|"runtime"} phase @param {Pins} pins */
export function validateSession(row, instance, phase, pins) {
  validateInstance(instance, pins);
  exact(row, ["db","who","effective","addr","port","ver","standby","ro","started","backendPid",
    "superuser","createdb","createrole","replication","bypassrls","hasMembership","login","inherit","searchPath","schemas","temp"], "identity");
  requireCheck(row?.db === DB, "database");
  requireCheck(row.who === ROLE && row.effective === ROLE, "identity");
  for (const flag of /** @type {const} */ (["superuser", "createdb", "createrole", "replication", "bypassrls", "hasMembership"])) {
    requireCheck(row[flag] === false, "privileges");
  }
  requireCheck(row.login === true && row.inherit === false && row.temp === false &&
    row.searchPath === "pg_catalog, public" && row.schemas === "pg_catalog,public","privileges");
  requireCheck(row.addr === HOST && row.port === 5432, "endpoint");
  requireCheck(row.ver === "160016" && row.standby === false, "server");
  requireCheck(positive(row.backendPid), "backend");
  requireCheck((phase === "probe" && row.ro === "on") ||
    (phase === "runtime" && row.ro === "off"), "mode");
  const delta = epoch(row.started) - epoch(instance.started);
  requireCheck(delta >= 0 && delta <= 5, "timestamp");
}


/** @param {Pins} pins */
function validatePins(pins) {
  exact(pins, ["cluster","hba"], "policy");
  requireCheck(typeof pins.cluster === "string" && /^[1-9][0-9]{0,19}$/.test(pins.cluster) &&
    BigInt(pins.cluster) <= 18446744073709551615n &&
    typeof pins.hba === "string" && /^[A-F0-9]{64}$/.test(pins.hba), "policy");
}

// Only a future external launcher can establish provenance. This binds the
// supplied records and detects drift; it cannot authenticate its caller.
/** @param {Target} input @param {Pins} pins @param {Target} configured */
export function bindPolicy(input, pins, configured) {
  validateTarget(input);
  validatePins(pins);
  validateTarget(configured);
  requireCheck(isDeepStrictEqual(input, configured), "adapter");
  const target = Object.freeze({
    ...input, env: Object.freeze({...input.env}), inheritedNames: Object.freeze([...input.inheritedNames])
  });
  const identity = Object.freeze({...pins});
  return Object.freeze({
    target, pins: identity,
    /** @param {Target} current */
    check(current) {
      validateTarget(input);
      validateTarget(current);
      validatePins(pins);
      requireCheck(isDeepStrictEqual(input, target) && isDeepStrictEqual(current, target) &&
        isDeepStrictEqual(pins, identity), "drift");
    }
  });
}
