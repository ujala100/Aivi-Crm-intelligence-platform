import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { BookOpenIcon, CopyIcon, MessagesSquareIcon, SearchIcon, SpeechIcon, type LucideIcon } from "lucide-react";
import { useSearchParams } from "react-router";
import { PRICING_SLABS } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/components/pipeline/format";
import { toast } from "@/components/ui/toast";

interface Script {
  id: string;
  title: string;
  stage: "Stage 1–2" | "Stage 5–6" | "Objection handling";
  body: string;
}

const CAMPUS_SCRIPTS: Script[] = [
  {
    id: "pb_1",
    title: "Cold call opener (T&P cell)",
    stage: "Stage 1–2",
    body: "Hi [Name], calling from AIVI Campus OS. We help placement cells boost Day-1 offer conversions with AI mock interviews and recruiter readiness analytics. Do you have 2 minutes to see how peer Tier-1 campuses run a 1-day free pilot?"
  },
  {
    id: "pb_2",
    title: "Demo follow-up & MOU nudge",
    stage: "Stage 5–6",
    body: "Hi [Name], thanks for joining the walkthrough. Sharing the Pro Flagship MOU summary (₹2,49,999/yr) with the 1-day free pilot schedule included so your Registrar can sign off this week."
  },
  {
    id: "pb_3",
    title: "Objection: \"Budget is tight this semester\"",
    stage: "Objection handling",
    body: "Completely understand. That is why we start with a zero-cost 1-day Free Pilot Session for 100 final-year students—you only proceed to Starter (₹99,999) or Growth (₹1,79,999) after seeing the placement readiness scorecards."
  }
];

const HMW_SCRIPTS: Script[] = [
  {
    id: "pb_hw_1",
    title: "Security audit opener (CTO / CISO)",
    stage: "Stage 1–2",
    body: "Hi [Name], calling from HackMyWebsite.io. We run fast, developer-friendly OWASP & API pentests with 48-hour triage turnaround. Would you be open to a 15-minute scoping call this week?"
  },
  {
    id: "pb_hw_2",
    title: "Compliance & SOC2 follow-up",
    stage: "Stage 5–6",
    body: "Hi [Name], following up on our red-team walkthrough. Attached the Pro Red Team scope (₹2,49,999) including one complimentary re-test certificate for your SOC2 auditor."
  },
  {
    id: "pb_hw_3",
    title: "Objection: \"We already have automated scanners\"",
    stage: "Objection handling",
    body: "Scanners catch surface CVEs, whereas our manual business-logic testing uncovers auth bypasses and IDORs before attackers or enterprise procurement teams do."
  }
];

const STAGE_CHIPS = ["ALL", "Stage 1–2", "Stage 5–6", "Objection handling"] as const;
const GUIDE_CARDS: readonly [LucideIcon, string, string][] = [
  [BookOpenIcon, "Overview", "Selling points and buyer priorities"],
  [SpeechIcon, "Pitchbook", "Call openers and follow-ups"],
  [MessagesSquareIcon, "Q&A", "Objections and closing responses"]
];

export function PlaybookPage() {
  const workspace = useCurrentWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const stageParam = searchParams.get("stage");
  const [query, setQuery] = useState("");
  const [stageChip, setStageChip] = useState<string>(() => {
    if (stageParam === "1" || stageParam === "2") return "Stage 1–2";
    if (stageParam === "5" || stageParam === "6") return "Stage 5–6";
    return "ALL";
  });
  const [guide, setGuide] = useState(-1);
  const [saved, setSaved] = useState("");
  const scripts = workspace === "campus" ? CAMPUS_SCRIPTS : HMW_SCRIPTS;
  const plans = PRICING_SLABS[workspace];

  const filteredScripts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return scripts.filter((script) => {
      if (stageChip !== "ALL" && script.stage !== stageChip) return false;
      if (!normalized) return true;
      return [script.title, script.body, script.stage].some((value) => value.toLowerCase().includes(normalized));
    });
  }, [query, scripts, stageChip]);

  async function copyScript(title: string, body: string) {
    try {
      await navigator.clipboard.writeText(body);
      toast.success(`Copied ${title}`, { description: "Copy-only · nothing sent" });
    } catch {
      toast.error("Could not copy the script.");
    }
  }

  async function openSavedGuide(file: File | undefined) {
    if (!file) return;
    const template = document.createElement("template");
    template.innerHTML = await file.text();
    template.content.querySelectorAll("style,script,noscript").forEach((element) => element.remove());
    setSaved(template.content.textContent?.trim() || "No readable text found.");
    setGuide(3);
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="text-xs font-medium text-muted-foreground">
          {WORKSPACE_LABELS[workspace].productName} · Plans &amp; scripts
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Playbook</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search copy-ready call openers, demo follow-ups, and objection responses by stage.
        </p>
      </header>

      <Badge variant="amber">Sample data · scripts and guides TODO(api)</Badge>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{WORKSPACE_LABELS[workspace].productName} sales guide</h2>
            <p className="mt-1 text-xs text-muted-foreground">Practice a pitch or read a saved guide privately in this tab.</p>
          </div>
          <label className="cursor-pointer rounded-full border border-border bg-muted/40 px-4 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
            Open saved HTML
            <input type="file" accept=".html,.htm" className="sr-only" onChange={(event) => void openSavedGuide(event.target.files?.[0])} />
          </label>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {GUIDE_CARDS.map(([Icon, title, description], index) => (
            <button
              key={title as string}
              type="button"
              onClick={() => setGuide(guide === index ? -1 : index)}
              aria-expanded={guide === index}
              className="flex items-center gap-4 rounded-xl border border-border bg-muted/40 p-4 text-left transition-colors hover:bg-muted"
            >
              <Icon className="size-5 shrink-0 text-primary" />
              <span>
                <strong className="block text-sm">{title}</strong>
                <span className="block text-xs text-muted-foreground">{description}</span>
              </span>
            </button>
          ))}
        </div>
        {guide >= 0 && (
          <div className="border-t border-border pt-4 text-sm leading-relaxed">
            {guide === 0 && (
              <p>{workspace === "campus"
                ? "Ask the placement team about student readiness, placement rates and upcoming recruitment drives. Use the walkthrough to connect interview practice to their next hiring cycle."
                : "Identify the decision maker, scope, review timeline and reporting requirements before proposing a plan."}</p>
            )}
            {(guide === 1 || guide === 2) && scripts
              .filter((_, index) => guide === 1 ? index < 2 : index >= 2)
              .map((script) => (
                <p className="mb-3" key={script.id}><strong className="block text-primary">{script.title}</strong>{script.body}</p>
              ))}
            {guide === 3 && (
              <div>
                <Button variant="outline" size="sm" onClick={() => { setGuide(-1); setSaved(""); }}>Close guide</Button>
                <p className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words">{saved}</p>
              </div>
            )}
          </div>
        )}
      </section>

      {workspace === "campus" && (
        <section className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Annual campus pricing</p>
          <h2 className="text-2xl font-bold">₹200 + GST</h2>
          <p className="text-xs text-muted-foreground">Per student per year. Confirm the student count after the demo.</p>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border bg-card p-3.5">
        <div className="relative min-w-[220px] max-w-sm flex-1">
          <SearchIcon className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search scripts, objections, pricing..."
            className="h-9 w-full rounded-[10px] border border-input bg-muted/40 pr-3 pl-9 text-sm focus:ring-2 focus:ring-ring focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STAGE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setStageChip(chip);
                if (stageParam) setSearchParams({});
              }}
              className={`h-8 cursor-pointer rounded-[10px] border px-3 text-xs font-medium transition-colors ${
                stageChip === chip
                  ? "border-primary/25 bg-secondary text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {chip === "ALL" ? "All stages" : chip}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <div
            key={plan.key}
            className={plan.isDefault
              ? "space-y-1 rounded-[20px] bg-gradient-to-br from-primary to-primary-hover p-4 text-primary-foreground"
              : "space-y-1 rounded-[20px] border border-border bg-card p-4"}
          >
            <p className={`text-xs font-medium ${plan.isDefault ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{plan.label}</p>
            <p className="text-2xl font-bold tabular-nums">{formatInr(plan.amountInr)}</p>
            <p className={`text-xs ${plan.isDefault ? "text-primary-foreground/85" : "text-primary"}`}>{plan.isDefault ? "Default plan" : "Annual plan"}</p>
          </div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {filteredScripts.map((script) => (
          <motion.article
            key={script.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col justify-between space-y-4 rounded-[20px] border border-border bg-card p-5"
          >
            <div className="space-y-2.5">
              <Badge variant="blue">{script.stage}</Badge>
              <h2 className="text-base font-semibold">{script.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{script.body}</p>
            </div>
            <Button variant="outline" onClick={() => void copyScript(script.title, script.body)} className="w-full">
              <CopyIcon />Copy script
            </Button>
          </motion.article>
        ))}
      </motion.div>
    </div>
  );
}
