export const WORKSPACES = ["campus", "hmw"] as const;
export type Workspace = (typeof WORKSPACES)[number];

export interface PricingSlab {
  key: string;
  label: string;
  amountInr: number;
  description: string;
  isDefault?: boolean;
}

export const PRICING_SLABS: Record<Workspace, readonly PricingSlab[]> = {
  campus: [
    { key: "starter", label: "Starter", amountInr: 99_999, description: "Up to 1,000 students" },
    { key: "growth", label: "Growth", amountInr: 179_999, description: "1,001–2,000 students" },
    { key: "pro_flagship", label: "Pro Flagship", amountInr: 249_999, description: "2,001–3,000 students", isDefault: true },
    { key: "university_enterprise", label: "University Enterprise", amountInr: 450_000, description: "3,000+ students" }
  ],
  hmw: [
    { key: "builder_pro_annual", label: "Builder Pro Annual", amountInr: 18_000, description: "Annual individual builder plan", isDefault: true },
    { key: "agency_white_label", label: "Agency White-Label Pro", amountInr: 59_988, description: "10 Targets + Custom PDF" },
    { key: "enterprise_devsecops", label: "Enterprise DevSecOps", amountInr: 150_000, description: "Custom enterprise security tier" }
  ]
} as const;

export const HMW_TECH_STACK_TAGS = [
  "Cursor",
  "Lovable",
  "Next.js",
  "Supabase",
  "WordPress",
  "Shopify",
  "React",
  "Vercel"
] as const;

export const CHANNEL_PARTNERS = [
  "Direct",
  "Grras Solutions",
  "Seventh Sense",
  "Edunet Foundation",
  "Other Partner"
] as const;
