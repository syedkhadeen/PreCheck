"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { toast } from "sonner";
import type { CoverageResult, RiskFlag } from "@/lib/dental/types";

type TP = { id: string; label: string; patient_name: string; payer: string };
type Step = { seq: number; step_type: string; name?: string; content?: unknown };
type Predet = { id: string; status: string; content: Record<string, unknown> } | null;
type PreCheck = {
  patient: { name: string; missing_teeth: number[] };
  plan: { payer_name: string; plan_name: string; annual_max: number; used_ytd: number };
  coverage: CoverageResult;
  risks: RiskFlag[];
  predetermination: Predet;
};

const TOOL_LABEL: Record<string, string> = {
  get_patient_plan: "Loading patient + plan",
  predict_coverage: "Computing coverage",
  scan_denial_risks: "Scanning denial traps",
  retrieve_plan_rules: "Retrieving plan policy (RAG)",
  draft_predetermination: "Drafting predetermination",
  task: "Delegating to verifier subagent",
};

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

const sevColor: Record<RiskFlag["severity"], string> = {
  high: "border-red-300 bg-red-50 text-red-900",
  medium: "border-amber-300 bg-amber-50 text-amber-900",
  info: "border-sky-300 bg-sky-50 text-sky-900",
};

export default function Home() {
  const [plans, setPlans] = useState<TP[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [narrative, setNarrative] = useState("");
  const [result, setResult] = useState<PreCheck | null>(null);
  const streamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/treatment-plans")
      .then((r) => r.json())
      .then((d) => setPlans(d.treatment_plans ?? []))
      .catch(() => toast.error("Could not load treatment plans. Is the DB seeded?"));
  }, []);

  useEffect(() => {
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight });
  }, [steps, narrative]);

  async function loadResult(id: string) {
    const r = await fetch(`/api/precheck/${id}`);
    if (r.ok) setResult(await r.json());
  }

  async function run() {
    if (!selected) return;
    setRunning(true);
    setSteps([]);
    setNarrative("");
    setResult(null);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ treatment_plan_id: selected }),
      });
      if (!res.body) throw new Error("no stream");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.replace(/^data: /, "").trim();
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "step") setSteps((s) => [...s, ev]);
          else if (ev.type === "token") setNarrative((n) => n + ev.text);
          else if (ev.type === "done") await loadResult(selected);
          else if (ev.type === "error") toast.error(ev.message);
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Run failed");
    } finally {
      setRunning(false);
    }
  }

  async function approve(id: string) {
    const r = await fetch(`/api/predetermination/${id}/approve`, { method: "POST" });
    if (r.ok) {
      toast.success("Predetermination approved");
      await loadResult(selected);
    } else toast.error("Approval failed");
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-6 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-tight">PreCheck</h1>
            <p className="text-xs text-stone-500">
              Dental denial prevention — know the cost &amp; catch the traps before you treat
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-6 py-6 lg:grid-cols-[320px_1fr_1fr]">
        {/* Left: input */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Run a pre-check</CardTitle>
            <CardDescription>Pick a proposed treatment plan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select value={selected} onValueChange={(v) => setSelected(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select treatment plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.patient_name} — {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={run} disabled={!selected || running} className="w-full">
              {running ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Running…
                </>
              ) : (
                <>
                  <Activity className="mr-2 h-4 w-4" /> Run Pre-Check
                </>
              )}
            </Button>
            <p className="text-xs text-stone-500">
              Each demo case triggers a different denial trap: annual max, downgrade,
              missing-tooth, predetermination.
            </p>
          </CardContent>
        </Card>

        {/* Center: agent activity + audit trail */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-teal-600" /> Agent activity
            </CardTitle>
            <CardDescription>Live harness steps — the audit trail.</CardDescription>
          </CardHeader>
          <CardContent>
            <div ref={streamRef} className="h-[460px] overflow-y-auto pr-3">
              {steps.length === 0 && !narrative && (
                <p className="text-sm text-stone-400">
                  Run a pre-check to watch the Deep Agent plan, call tools, and verify.
                </p>
              )}
              <ol className="space-y-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Badge
                      variant={s.step_type === "tool_call" ? "default" : "secondary"}
                      className="mt-0.5 shrink-0"
                    >
                      {s.step_type === "tool_call" ? "call" : "result"}
                    </Badge>
                    <div className="min-w-0">
                      <span className="font-medium">
                        {TOOL_LABEL[s.name ?? ""] ?? s.name}
                      </span>
                      {s.step_type === "tool_result" && (
                        <pre className="mt-1 max-h-24 overflow-auto rounded bg-stone-100 p-2 text-[11px] text-stone-600">
                          {JSON.stringify(s.content, null, 2).slice(0, 600)}
                        </pre>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {narrative && (
                <>
                  <Separator className="my-3" />
                  <div className="whitespace-pre-wrap text-sm leading-relaxed">
                    {narrative}
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right: results */}
        <div className="space-y-5">
          {result ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4 text-teal-600" /> Patient cost sheet
                  </CardTitle>
                  <CardDescription>
                    {result.patient.name} · {result.plan.payer_name} {result.plan.plan_name} ·
                    benefit left {money(result.coverage.remaining_before)} of{" "}
                    {money(result.plan.annual_max)}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-stone-500">
                        <th className="pb-1">Procedure</th>
                        <th className="pb-1 text-right">Fee</th>
                        <th className="pb-1 text-right">Plan pays</th>
                        <th className="pb-1 text-right">Patient owes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.coverage.lines.map((l, i) => (
                        <tr key={i} className="border-t">
                          <td className="py-1.5">
                            <div className="font-medium">
                              {l.cdt_code}
                              {l.tooth ? ` · #${l.tooth}` : ""}
                            </div>
                            <div className="text-xs text-stone-500">{l.description}</div>
                          </td>
                          <td className="text-right align-top">{money(l.fee)}</td>
                          <td className="text-right align-top text-teal-700">
                            {money(l.plan_pays)}
                          </td>
                          <td className="text-right align-top font-medium">
                            {money(l.patient_owes)}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t-2 font-semibold">
                        <td className="py-1.5">Total</td>
                        <td className="text-right">{money(result.coverage.total_fee)}</td>
                        <td className="text-right text-teal-700">
                          {money(result.coverage.total_plan_pays)}
                        </td>
                        <td className="text-right">
                          {money(result.coverage.total_patient_owes)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <AlertTriangle className="h-4 w-4 text-amber-600" /> Denial risks
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {result.risks.length === 0 ? (
                    <p className="flex items-center gap-2 text-sm text-teal-700">
                      <CheckCircle2 className="h-4 w-4" /> No denial traps detected.
                    </p>
                  ) : (
                    result.risks.map((r, i) => (
                      <div key={i} className={`rounded-lg border p-3 text-sm ${sevColor[r.severity]}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{r.title}</span>
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {r.severity}
                          </Badge>
                        </div>
                        <p className="mt-1">{r.explanation}</p>
                        <p className="mt-1 text-xs opacity-80">
                          <span className="font-medium">Affected:</span> {r.affected.join(", ")}
                        </p>
                        <p className="mt-1 text-xs">
                          <span className="font-medium">Do:</span> {r.recommendation}
                        </p>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {result.predetermination && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldCheck className="h-4 w-4 text-teal-600" /> Predetermination
                    </CardTitle>
                    <CardDescription>
                      Status:{" "}
                      <Badge
                        variant={
                          result.predetermination.status === "approved"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {result.predetermination.status}
                      </Badge>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-stone-600">
                      {String(result.predetermination.content?.narrative ?? "")}
                    </p>
                    {result.predetermination.status === "draft" && (
                      <Button size="sm" onClick={() => approve(result.predetermination!.id)}>
                        <CheckCircle2 className="mr-2 h-4 w-4" /> Approve &amp; file
                      </Button>
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <Card className="h-fit">
              <CardContent className="py-10 text-center text-sm text-stone-400">
                Results appear here after a pre-check runs.
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
