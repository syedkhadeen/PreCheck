"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { CoverageResult, RiskFlag } from "@/lib/dental/types";

export type TP = { id: string; label: string; patient_name: string; payer: string };
export type Step = { seq: number; step_type: string; name?: string; content?: unknown };
export type Predet = { id: string; status: string; content: Record<string, unknown> } | null;
export type PreCheck = {
  patient: { name: string; missing_teeth: number[] };
  plan: { payer_name: string; plan_name: string; annual_max: number; used_ytd: number };
  coverage: CoverageResult;
  risks: RiskFlag[];
  at_risk: number;
  predetermination: Predet;
};

/** Owns all PreCheck client state: the plan list, a streamed agent run, and approval. */
export function usePrecheck() {
  const [plans, setPlans] = useState<TP[]>([]);
  const [selected, setSelected] = useState("");
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [narrative, setNarrative] = useState("");
  const [result, setResult] = useState<PreCheck | null>(null);
  const streamRef = useRef<HTMLDivElement>(null);

  async function refreshPlans() {
    try {
      const d = await (await fetch("/api/treatment-plans")).json();
      setPlans(d.treatment_plans ?? []);
    } catch {
      toast.error("Could not load treatment plans. Is the DB seeded?");
    }
  }

  useEffect(() => {
    refreshPlans();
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

  return { plans, selected, setSelected, running, steps, narrative, result, streamRef, run, approve, refreshPlans };
}
