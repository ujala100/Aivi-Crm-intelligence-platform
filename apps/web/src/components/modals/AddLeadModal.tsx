
import type { Workspace } from "@aivi/shared";
import { Input } from "@/components/ui/input";
import { useEffect, useState, type FormEvent } from "react";
import { useApiClient } from "@/lib/apiClient";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/apiClient";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AddLeadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace;
}

const states = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const partners = [
  "Direct",
  "Grras Solutions",
  "Seventh Sense",
  "Edunet Foundation",
  "Other Partner",
];

const pricingOptions = {
  campus: [
    { value: "starter", label: "Starter", amount: 99999 },
    { value: "growth", label: "Growth", amount: 179999 },
    { value: "pro_flagship", label: "Pro Flagship", amount: 249999 },
    { value: "university_enterprise", label: "University Enterprise", amount: 450000 },
  ],
  hmw: [
    { value: "builder_pro_annual", label: "Builder Pro Annual", amount: 18000 },
    { value: "agency_white_label", label: "Agency White-Label Pro", amount: 59988 },
    { value: "enterprise_devsecops", label: "Enterprise DevSecOps", amount: 150000 },
  ],
};

type FormData = {
  name: string; city: string; state: string; website: string;
  pricing: string; partner: string; contactName: string; role: string;
  phone: string; email: string; linkedin: string;
};

function initialForm(workspace: Workspace): FormData {
  return {
    name: "", city: "", state: "", website: "",
    pricing: workspace === "campus" ? "pro_flagship" : "builder_pro_annual",
    partner: "Direct", contactName: "", role: "", phone: "", email: "", linkedin: "",
  };
}

type CreateAccountResult = {
  account: { account_id: string };
  possibleDuplicates: Array<{ account_id: string; name: string; stage: number }>;
};

export function AddLeadModal({
  open,
  onOpenChange,
  workspace,
}: AddLeadModalProps) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const isCampus = workspace === "campus";
  const [form, setForm] = useState(() => initialForm(workspace));
  const [selectedTechStacks, setSelectedTechStacks] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [duplicates, setDuplicates] = useState<CreateAccountResult["possibleDuplicates"]>([]);

  const techStackOptions = ["Cursor", "Lovable", "Next.js", "Supabase", "WordPress", "Shopify", "React", "Vercel"];
  const options = isCampus ? pricingOptions.campus : pricingOptions.hmw;

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(workspace));
    setSelectedTechStacks([]);
    setError("");
    setSuccess("");
    setDuplicates([]);
  }, [open, workspace]);

  function updateField(field: keyof FormData, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function toggleTechStack(stack: string) {
    setSelectedTechStacks((previous) =>
      previous.includes(stack) ? previous.filter((item) => item !== stack) : [...previous, stack]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || success) return;
    const name = form.name.trim();
    if (name.length < 2) {
      setError("Please enter a name with at least 2 characters.");
      return;
    }
    const pricing = options.find((item) => item.value === form.pricing);
    if (!pricing) {
      setError("Please select a pricing slab.");
      return;
    }
    const optional = (value: string) => value.trim() || undefined;
    const payload = {
      workspace,
      name,
      ...(isCampus ? { city: optional(form.city), state_region: optional(form.state) } : {
        website_url: optional(form.website),
        tech_stack: selectedTechStacks,
      }),
      pricing_slab: pricing.value,
      deal_value_inr: pricing.amount,
      channel_partner: form.partner,
      primary_contact_name: optional(form.contactName),
      primary_contact_role: optional(form.role),
      primary_phone: optional(form.phone),
      primary_email: optional(form.email),
      linkedin_url: optional(form.linkedin),
    };
    setIsSaving(true);
    setError("");
    try {
      const result = await api.post<CreateAccountResult>("/accounts", payload);
      setDuplicates(result.data.possibleDuplicates ?? []);
      setSuccess(isCampus ? "College saved to the shared pool." : "Startup saved to the shared pool.");
      // Refresh lead lists using the project's shared query client.
      void queryClient.invalidateQueries();
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldIssue = err.fieldIssues[0];

        setError(
          fieldIssue
            ? `${fieldIssue.path}: ${fieldIssue.message}`
            : err.message
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Could not save the lead. Please try again."
        );
      }
    } finally {
      setIsSaving(false);
    }
  }
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isCampus ? "Add College" : "Add Lead"}
            </DialogTitle>

            <DialogDescription>
              {isCampus
                ? "Add a new college to the Campus OS pipeline."
                : "Add a new business to the HackMyWebsite pipeline."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="grid gap-5 py-4">
            {/* ACCOUNT PROFILE */}
            <section className="grid gap-4 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Account Profile</h3>
                <span className="text-xs text-muted-foreground">
                  Initial Stage: 1. Start (Unclaimed)
                </span>
              </div>

              {/* ACCOUNT NAME */}
              <div className="grid gap-2">
                <label htmlFor="accountName">
                  {isCampus
                    ? "College / University Name"
                    : "Startup / App / Agency Name"}
                </label>

                <Input
                  id="accountName"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  placeholder={
                    isCampus
                      ? "e.g. KIET Group of Institutions, Ghaziabad"
                      : "e.g. Acme SaaS Inc."
                  }
                />
              </div>

              {isCampus ? (
                <>
                  {/* CAMPUS CITY */}
                  <div className="grid gap-2">
                    <label htmlFor="city">City / District</label>
                    <Input
                      id="city"
                      value={form.city}
                      onChange={(event) => updateField("city", event.target.value)}
                      placeholder="e.g. Ghaziabad"
                    />
                  </div>

                  {/* CAMPUS STATE AND TIER */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <label htmlFor="state">State</label>
                      <Select value={form.state} onValueChange={(value) => updateField("state", value)}>
                        <SelectTrigger id="state" className="w-full">
                          <SelectValue placeholder="Select state" />
                        </SelectTrigger>
                        <SelectContent>
                          {states.map((state) => (
                            <SelectItem key={state} value={state}>
                              {state}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Institutional tier and university affiliation are not saved by the current API.</p>
                </>
              ) : (
                <>
                  {/* HMW WEBSITE AND SEGMENT */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <label htmlFor="website">Website URL</label>
                      <Input
                        id="website"
                        value={form.website}
                        onChange={(event) => updateField("website", event.target.value)}
                        type="url"
                        placeholder="https://example.com"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Segment and launch URL are not saved by the current API.</p>
                  {/* TECH STACK TAGS */}
                  <div className="grid gap-2">
                    <label>Tech Stack Tags</label>

                    <div className="flex flex-wrap gap-2 rounded-md border bg-muted/30 p-3">
                      {techStackOptions.map((stack) => {
                        const isSelected = selectedTechStacks.includes(stack);

                        return (
                          <button
                            key={stack}
                            type="button"
                            onClick={() => toggleTechStack(stack)}
                            aria-pressed={isSelected}
                            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${isSelected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground hover:bg-accent"
                              }`}
                          >
                            {stack}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* PRICING AND PARTNER */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label htmlFor="pricing">Target Pricing Slab</label>

                  <Select value={form.pricing} onValueChange={(value) => updateField("pricing", value)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select pricing slab" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label} : INR {item.amount.toLocaleString("en-IN")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <label htmlFor="partner">Channel Partner Attribution</label>

                  <Select value={form.partner} onValueChange={(value) => updateField("partner", value)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select partner" />
                    </SelectTrigger>

                    <SelectContent>
                      {partners.map((partner) => (
                        <SelectItem key={partner} value={partner}>
                          {partner}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {/* PRIMARY DECISION MAKER CONTACT */}
              <section className="grid gap-4 rounded-lg border p-4">
                <h3 className="font-semibold">
                  Primary Decision Maker Contact (Optional)
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                  {/* Contact Name */}
                  <div className="grid gap-2">
                    <label htmlFor="contactName">Contact Name</label>
                    <Input
                      id="contactName"
                      value={form.contactName}
                      onChange={(event) => updateField("contactName", event.target.value)}
                      placeholder={isCampus ? "e.g. Dr. Sharma" : "e.g. Founder Name"}
                    />
                  </div>

                  {/* Designation */}
                  <div className="grid gap-2">
                    <label htmlFor="designation">Designation / Role</label>
                    <Input
                      id="designation"
                      value={form.role}
                      onChange={(event) => updateField("role", event.target.value)}
                      placeholder={isCampus ? "e.g. Head TPO" : "e.g. Founder"}
                    />
                  </div>

                  {/* Phone */}
                  <div className="grid gap-2">
                    <label htmlFor="contactPhone">Direct Phone Number</label>
                    <Input
                      id="contactPhone"
                      value={form.phone}
                      onChange={(event) => updateField("phone", event.target.value)}
                      type="tel"
                      placeholder="+91 98765 43210"
                    />
                  </div>

                  {/* Email */}
                  <div className="grid gap-2">
                    <label htmlFor="contactEmail">Official Email Address</label>
                    <Input
                      id="contactEmail"
                      value={form.email}
                      onChange={(event) => updateField("email", event.target.value)}
                      type="email"
                      placeholder="e.g. contact@example.com"
                    />
                  </div>

                  {/* LinkedIn */}
                  <div className="grid gap-2 sm:col-span-2">
                    <label htmlFor="linkedinUrl">LinkedIn Profile URL</label>
                    <Input
                      id="linkedinUrl"
                      value={form.linkedin}
                      onChange={(event) => updateField("linkedin", event.target.value)}
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                    />
                  </div>

                </div>
              </section>
            </section>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {success && (
              <div role="status" className="grid gap-2 text-sm">
                <p>{success}</p>
                {duplicates.length > 0 && (
                  <div className="rounded-md border p-3">
                    <p>Possible duplicates found. The lead was still created:</p>
                    <ul className="list-disc pl-5">
                      {duplicates.map((item) => <li key={item.account_id}>{item.name} (ID: {item.account_id})</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {/* FORM ACTIONS */}
            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                disabled={isSaving}
                className="rounded-md border px-5 py-2.5 text-sm font-medium hover:bg-muted"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSaving || !!success}
                className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                {isSaving ? "Saving..." : success ? "Saved" : isCampus ? "+ Save College to Shared Pool" : "+ Save Startup to Shared Pool"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    );
  }


