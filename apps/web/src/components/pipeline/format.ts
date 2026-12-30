import { PRICING_SLABS, STAGES, type StageCode, type Workspace } from "@aivi/shared";

const TIME_ZONE = "Asia/Kolkata";
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric"
});
const dayKeyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
const rupeeFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Short Indian amounts: INR 18,000, INR 2.50 L, INR 6.82 Cr. */
export function formatInr(amount: number): string {
  if (amount < 100_000) return `INR ${rupeeFormat.format(amount)}`;
  const lakh = (amount / 100_000).toFixed(2);
  // 99,99,999 rounds up to 100 lakh, which should read as 1 crore.
  if (Number(lakh) < 100) return `INR ${lakh} L`;
  return `INR ${(amount / 10_000_000).toFixed(2)} Cr`;
}

/** 1 lead, 1,200 leads. */
export function formatLeadCount(count: number): string {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? "lead" : "leads"}`;
}

/** A stage inside a sentence: Stage 1 (Start). The shared label, "1. Start", reads as the end of one. */
export function formatStageInText(workspace: Workspace, stage: StageCode): string {
  const name = STAGES[stage]!.labels[workspace].replace(/^\d+\.\s*/, "");
  return `Stage ${stage} (${name})`;
}

/** Dates are always shown in Indian time, wherever the browser is. */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** The Indian calendar day as YYYY-MM-DD, so two days can be compared as text. */
export function istDay(date: Date): string {
  return dayKeyFormat.format(date);
}

/**
 * The only place phone numbers are prepared for display. They are partly hidden, as in
 * the design. To show full numbers everywhere, make this return `phone ?? "No phone"`.
 */
export function formatPhone(phone: string | null): string {
  if (!phone) return "No phone";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return "*".repeat(digits.length);
  const local = digits.slice(-10);
  const countryCode = digits.slice(0, -10) || "91";
  return `+${countryCode} ${local.slice(0, 2)}*** **${local.slice(-3)}`;
}

const findPlan = (workspace: Workspace, pricingSlab: string | null) =>
  PRICING_SLABS[workspace].find((slab) => slab.key === pricingSlab);

/** Plan name from the shared price list, or the saved text if the plan is no longer listed. */
export function formatPlanName(workspace: Workspace, pricingSlab: string | null): string {
  return findPlan(workspace, pricingSlab)?.label ?? (pricingSlab || "No plan");
}

/** Plan name with its list price. */
export function formatPlan(workspace: Workspace, pricingSlab: string | null): string {
  const plan = findPlan(workspace, pricingSlab);
  const name = formatPlanName(workspace, pricingSlab);
  return plan ? `${name} (${formatInr(plan.amountInr)})` : name;
}

export function formatRep(repNames: ReadonlyMap<string, string>, uid: string | null): string {
  return uid ? (repNames.get(uid) ?? "Another rep") : "Unassigned";
}

/** Short time since something happened: Just now, 5h ago, 3d ago. */
export function formatAgo(iso: string, now: Date): string {
  const hours = Math.floor((now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Just now";
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

const STATE_CODES: Record<string, string> = {
  "andaman and nicobar islands": "AN",
  "andhra pradesh": "AP",
  "arunachal pradesh": "AR",
  assam: "AS",
  bihar: "BR",
  chandigarh: "CH",
  chhattisgarh: "CG",
  "dadra and nagar haveli and daman and diu": "DH",
  delhi: "DL",
  goa: "GA",
  gujarat: "GJ",
  haryana: "HR",
  "himachal pradesh": "HP",
  "jammu and kashmir": "JK",
  jharkhand: "JH",
  karnataka: "KA",
  kerala: "KL",
  ladakh: "LA",
  lakshadweep: "LD",
  "madhya pradesh": "MP",
  maharashtra: "MH",
  manipur: "MN",
  meghalaya: "ML",
  mizoram: "MZ",
  nagaland: "NL",
  odisha: "OD",
  puducherry: "PY",
  punjab: "PB",
  rajasthan: "RJ",
  sikkim: "SK",
  "tamil nadu": "TN",
  telangana: "TG",
  tripura: "TR",
  "uttar pradesh": "UP",
  uttarakhand: "UK",
  "west bengal": "WB"
};

/** Short state name for tight spaces, or the saved text if it isn't a known state. */
export function formatStateCode(state: string | null): string | null {
  return STATE_CODES[state?.trim().toLowerCase() ?? ""] ?? state;
}
