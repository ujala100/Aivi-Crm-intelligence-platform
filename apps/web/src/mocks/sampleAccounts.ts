// Invented sample data. Every organisation and person here is made up, phone numbers
// follow the 90000 00xxx pattern of the API's dev seed, and .invalid addresses can't exist.
// Used only in sample mode (VITE_USE_MOCK_AUTH=true in development).
import { getStageKey, PRICING_SLABS, type StageCode, type Workspace } from "@aivi/shared";
import type { Account, TeamMember } from "@/components/pipeline/types";
import { isAdminRole, type SessionUser } from "@/lib/access";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const SAMPLE_TEAM: readonly TeamMember[] = [
  { uid: "mock_admin", fullName: "Alok Verma", role: "admin", assignedProducts: ["campus", "hmw"] },
  { uid: "mock_rep_3", fullName: "Ananya Sharma", role: "associate", assignedProducts: ["campus", "hmw"] },
  { uid: "mock_super_admin", fullName: "Meera Iyer", role: "super_admin", assignedProducts: ["campus", "hmw"] },
  { uid: "mock_rep_2", fullName: "Neha Kulkarni", role: "associate", assignedProducts: ["campus"] },
  { uid: "mock_rep_1", fullName: "Rohan Kapoor", role: "associate", assignedProducts: ["campus", "hmw"] }
];

type RepNumber = 1 | 2 | 3 | null;

/** name, city, state, contact, role, stage, plan index, partner, rep, callback in days, idle days */
type Row = [string, string, string, string, string, StageCode, number, string, RepNumber, number | null, number];

const CAMPUS: Row[] = [
  ["Brass Lantern Institute of Technology", "Aligarh", "Uttar Pradesh", "Dr. R. Verma", "TPO", 1, 2, "Direct", null, null, 3],
  ["Blue Gum Ridge Engineering College", "Coimbatore", "Tamil Nadu", "Dr. M. Sundaram", "Placement Head", 1, 1, "Edunet Foundation", null, null, 9],
  ["Sunlit Meadow Polytechnic", "Mathura", "Uttar Pradesh", "S. Tiwari", "Dean", 1, 0, "Direct", 1, -1, 2],
  ["Amber Dune School of Engineering", "Jaipur", "Rajasthan", "Prof. K. Mathur", "Principal", 1, 1, "Grras Solutions", null, null, 1],
  ["Olive Turtle Coast University", "Bhubaneswar", "Odisha", "Dr. P. Mohanty", "Registrar", 1, 3, "Seventh Sense", null, 2, 5],
  ["Cedar Slope Global University", "Dehradun", "Uttarakhand", "Dr. A. Negi", "Registrar", 2, 3, "Direct", 2, -4, 4],
  ["Lotus Lake Institute of Engineering", "Lucknow", "Uttar Pradesh", "R. Bansal", "TPO", 2, 2, "Grras Solutions", 1, -2, 11],
  ["Marble Falls Technical Campus", "Bhopal", "Madhya Pradesh", "Dr. L. Chouhan", "Dean", 2, 0, "Direct", 3, 0, 1],
  ["Orange Orchard College of Computing", "Nagpur", "Maharashtra", "Prof. V. Deshpande", "TPO", 2, 1, "Other Partner", 2, 3, 2],
  ["Granite Field College of Engineering", "Dharwad", "Karnataka", "Prof. S. Kulkarni", "TPO", 3, 1, "Direct", 3, 1, 1],
  ["Banyan Court Academy of Engineering", "Pune", "Maharashtra", "Dr. N. Joshi", "Director", 3, 2, "Edunet Foundation", 1, 0, 3],
  ["Golden Sand Institute of Science", "Jodhpur", "Rajasthan", "H. Rathore", "Placement Head", 3, 0, "Direct", 2, 5, 8],
  ["Clay Fort Institute of Technology", "Gwalior", "Madhya Pradesh", "Dr. S. Tomar", "TPO", 4, 2, "Seventh Sense", 1, 1, 0],
  ["Tea Garden Technical University", "Guwahati", "Assam", "Prof. D. Baruah", "Dean", 4, 3, "Direct", 3, -1, 2],
  ["Pine Ridge Hill University", "Dehradun", "Uttarakhand", "R. Rawat", "TPO", 5, 3, "Direct", 2, 0, 0],
  ["Eastern Harbour University", "Noida", "Uttar Pradesh", "Prof. V. Mehra", "Dean", 5, 3, "Grras Solutions", 3, 2, 1],
  ["Rice Delta Engineering College", "Tiruchirappalli", "Tamil Nadu", "Dr. G. Raman", "Principal", 5, 1, "Direct", 1, 3, 1],
  ["Palm Grove Institute of Technology", "Coimbatore", "Tamil Nadu", "Dr. T. Selvam", "Placement Head", 6, 2, "Edunet Foundation", 3, -3, 2],
  ["Pearl Plateau University", "Hyderabad", "Telangana", "Dr. K. Reddy", "Registrar", 6, 3, "Direct", 1, 4, 1],
  ["Kite Hill Institute of Engineering", "Ahmedabad", "Gujarat", "Prof. J. Patel", "Dean", 7, 2, "Other Partner", 2, 0, 3],
  ["Five Rivers University", "Phagwara", "Punjab", "Dr. K. Gill", "Director", 8, 3, "Direct", 1, 3, 2],
  ["Cashew Coast College", "Panaji", "Goa", "Dr. F. Naik", "Principal", 8, 1, "Seventh Sense", 3, 6, 4],
  ["Silver Birch Technical Campus", "Chandigarh", "Punjab", "S. Ahluwalia", "TPO", 9, 2, "Direct", 2, 7, 1],
  ["Jasmine Gate School of Technology", "Madurai", "Tamil Nadu", "Dr. B. Pandian", "Dean", 10, 3, "Direct", 1, null, 12],
  ["White Salt University", "Bhuj", "Gujarat", "Dr. M. Jadeja", "Registrar", 10, 2, "Grras Solutions", 3, null, 20],
  ["Apple Valley Polytechnic", "Shimla", "Himachal Pradesh", "P. Thakur", "TPO", 0, 0, "Direct", 2, null, 15]
];

const HMW: Row[] = [
  ["Pixel Mango Studio", "Bengaluru", "Karnataka", "Tara Menon", "Founder", 1, 1, "Direct", null, null, 2],
  ["Bluebrick Commerce", "Mumbai", "Maharashtra", "Imran Shaikh", "CTO", 1, 0, "Direct", null, null, 10],
  ["Loopcart Labs", "Pune", "Maharashtra", "Sana Pinto", "Founder", 1, 0, "Other Partner", 1, -1, 1],
  ["Kettle and Code", "Kochi", "Kerala", "Joel Thomas", "Agency Owner", 2, 1, "Direct", 3, -2, 3],
  ["Northlane Digital", "Gurugram", "Haryana", "Ritika Suri", "Agency Owner", 2, 1, "Direct", 1, 0, 9],
  ["Tiny Harbor Apps", "Chennai", "Tamil Nadu", "Arvind Kumar", "Founder", 3, 0, "Direct", 3, 1, 1],
  ["Quillstack", "Hyderabad", "Telangana", "Farah Ali", "CTO", 3, 2, "Direct", 1, 4, 2],
  ["Papaya Ledger", "Bengaluru", "Karnataka", "Dev Shenoy", "CTO", 4, 2, "Other Partner", 3, 0, 1],
  ["Orbit Threads", "Jaipur", "Rajasthan", "Kavya Jain", "Founder", 5, 0, "Direct", 1, 2, 0],
  ["Fernway Health Tech", "Ahmedabad", "Gujarat", "Nikhil Shah", "CTO", 5, 2, "Direct", 3, 1, 1],
  ["Copperfern Agency", "Mumbai", "Maharashtra", "Zoya Khan", "Agency Owner", 6, 1, "Direct", 1, -1, 2],
  ["Monsoon Metrics", "Kochi", "Kerala", "Alan George", "Founder", 7, 2, "Direct", 3, 3, 8],
  ["Lantern Retail", "Indore", "Madhya Pradesh", "Pooja Malviya", "CTO", 8, 2, "Other Partner", 1, 5, 1],
  ["Sparrow Sites", "Chandigarh", "Punjab", "Gurleen Sethi", "Agency Owner", 9, 1, "Direct", 3, 6, 2],
  ["Indigo Kite Software", "Bengaluru", "Karnataka", "Manoj Rao", "Founder", 10, 1, "Direct", 1, null, 14],
  ["Paperboat Payments", "Delhi", "Delhi", "Esha Gupta", "CTO", 0, 2, "Direct", 3, null, 18]
];

const HMW_STACKS = [["Next.js", "Vercel"], ["Shopify"], ["Lovable", "Supabase"], ["WordPress"], ["React", "Cursor"]];

function buildAccount(workspace: Workspace, row: Row, index: number, now: number): Account {
  const [name, city, state, contact, role, stage, planIndex, partner, rep, callbackDays, idleDays] = row;
  const at = (offset: number) => new Date(now + offset).toISOString();
  const plan = PRICING_SLABS[workspace][planIndex]!;
  const isHmw = workspace === "hmw";
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const domain = `${slug}.invalid`;
  const phoneTail = String((isHmw ? 500 : 100) + index);
  const lastActivity = at(-idleDays * DAY - HOUR);

  return {
    account_id: String((isHmw ? 2001 : 1001) + index),
    workspace,
    name,
    stage,
    stage_key: getStageKey(stage),
    assigned_rep_uid: rep ? `mock_rep_${rep}` : null,
    claimed_at: rep ? at(-(idleDays + 5) * DAY) : null,
    last_activity_at: lastActivity,
    next_callback_at: callbackDays === null ? null : at(callbackDays * DAY + HOUR),
    primary_contact_name: contact,
    primary_contact_role: role,
    primary_email: `contact@${domain}`,
    primary_phone: `+91 90000 00${phoneTail}`,
    phone_normalized: `9000000${phoneTail}`,
    linkedin_url: null,
    website_url: `https://${domain}`,
    website_domain: domain,
    state_region: state,
    city,
    pricing_slab: plan.key,
    deal_value_inr: plan.amountInr.toFixed(2),
    channel_partner: partner,
    tech_stack: isHmw ? HMW_STACKS[index % HMW_STACKS.length]! : [],
    security_score: isHmw ? 38 + ((index * 7) % 50) : null,
    missing_headers_count: isHmw ? 1 + (index % 6) : null,
    disqualified_reason: stage === 0 ? "Budget Mismatch" : null,
    reopen_after_date: null,
    demo_scheduled_at: stage === 5 ? at((callbackDays ?? 1) * DAY + 2 * HOUR) : null,
    demo_link: null,
    mou_sent_at: stage >= 6 ? at(-20 * DAY) : null,
    mou_doc_url: null,
    mou_signed_at: stage >= 8 ? at(-15 * DAY) : null,
    pilot_started_at: stage >= 9 ? at(-13 * DAY) : null,
    closed_won_at: stage === 10 ? lastActivity : null,
    version: 1,
    created_at: at(-60 * DAY),
    updated_at: lastActivity
  };
}

/** Stands in for the API, including which leads the server would send this user. */
export async function fetchSampleAccounts(
  user: Pick<SessionUser, "uid" | "role">,
  workspace: Workspace,
  /** Long enough to see the loading state, like a real request. */
  delayMs = 400
): Promise<Account[]> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  const now = Date.now();
  const accounts = (workspace === "campus" ? CAMPUS : HMW).map((row, index) =>
    buildAccount(workspace, row, index, now)
  );
  if (isAdminRole(user.role)) return accounts;
  return accounts.filter(
    ({ stage, assigned_rep_uid }) => assigned_rep_uid === user.uid || (stage === 1 && assigned_rep_uid === null)
  );
}
