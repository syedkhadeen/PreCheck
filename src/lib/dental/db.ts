import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { embed } from "@/lib/openai/embed";
import type { Patient, Plan, Procedure, TreatmentItem } from "./types";

export interface TreatmentContext {
  treatment_plan_id: string;
  patient: Patient;
  plan: Plan;
  items: TreatmentItem[];
  catalog: Record<string, Procedure>;
}

// A single agent run calls several tools that each need the same context.
// Cache it briefly so one run does one set of reads instead of N+1.
// shortcut: process-wide, stale up to 10s after a reseed. Upgrade to a
// request-scoped cache (or pass context into tools) if data changes mid-run.
const ctxCache = new Map<string, { ctx: TreatmentContext; exp: number }>();
const CTX_TTL_MS = 10_000;

/** Load everything the engine needs for one treatment plan (cached per run). */
export async function getTreatmentContext(
  treatmentPlanId: string,
): Promise<TreatmentContext> {
  const hit = ctxCache.get(treatmentPlanId);
  if (hit && hit.exp > Date.now()) return hit.ctx;

  const db = supabaseAdmin();

  const { data: tp, error: tpErr } = await db
    .from("treatment_plans")
    .select("id, patient_id")
    .eq("id", treatmentPlanId)
    .single();
  if (tpErr || !tp) throw new Error(`treatment_plan not found: ${treatmentPlanId}`);

  const { data: patient, error: pErr } = await db
    .from("patients")
    .select("id, name, coverage_start, missing_teeth, plan_id")
    .eq("id", tp.patient_id)
    .single();
  if (pErr || !patient) throw new Error("patient not found");

  const { data: plan, error: planErr } = await db
    .from("plans")
    .select("id, payer_name, plan_name, annual_max, used_ytd, coverage, rules")
    .eq("id", patient.plan_id)
    .single();
  if (planErr || !plan) throw new Error("plan not found");

  const { data: items, error: iErr } = await db
    .from("treatment_items")
    .select("cdt_code, tooth, fee")
    .eq("treatment_plan_id", treatmentPlanId);
  if (iErr) throw new Error(iErr.message);

  const codes = (items ?? []).map((i) => i.cdt_code);
  const { data: procs, error: cErr } = await db
    .from("procedures_catalog")
    .select("cdt_code, description, category, ucr_fee, downgrade_fee")
    .in("cdt_code", codes.length ? codes : ["__none__"]);
  if (cErr) throw new Error(cErr.message);

  const catalog: Record<string, Procedure> = {};
  for (const p of procs ?? []) catalog[p.cdt_code] = p as Procedure;

  const ctx: TreatmentContext = {
    treatment_plan_id: treatmentPlanId,
    patient: patient as Patient,
    plan: plan as Plan,
    items: (items ?? []) as TreatmentItem[],
    catalog,
  };
  ctxCache.set(treatmentPlanId, { ctx, exp: Date.now() + CTX_TTL_MS });
  return ctx;
}

/** Vector search over plan_rules (general + this plan's own clauses). */
export async function matchPlanRules(query: string, planId: string, count = 4) {
  const db = supabaseAdmin();
  const query_embedding = await embed(query);
  const { data, error } = await db.rpc("match_plan_rules", {
    query_embedding,
    match_plan_id: planId,
    match_count: count,
  });
  if (error) throw new Error(`match_plan_rules: ${error.message}`);
  return (data ?? []) as {
    id: string;
    clause_type: string;
    title: string;
    body: string;
    similarity: number;
  }[];
}

export async function insertPredetermination(
  treatmentPlanId: string,
  content: unknown,
) {
  const db = supabaseAdmin();
  // Replace any prior unapproved draft for this plan so re-runs don't pile up;
  // approved predeterminations are kept as history.
  await db
    .from("predeterminations")
    .delete()
    .eq("treatment_plan_id", treatmentPlanId)
    .eq("status", "draft");
  const { data, error } = await db
    .from("predeterminations")
    .insert({ treatment_plan_id: treatmentPlanId, content, status: "draft" })
    .select("id, status, content")
    .single();
  if (error) throw new Error(`insert predetermination: ${error.message}`);
  return data;
}

/** Append one audit step. Best-effort — never throws into the agent loop. */
export async function logStep(step: {
  run_id: string;
  treatment_plan_id?: string | null;
  seq: number;
  step_type: string;
  name?: string;
  content?: unknown;
}) {
  try {
    await supabaseAdmin().from("agent_steps").insert(step);
  } catch {
    // swallow: audit logging must not break the run
  }
}

export async function getAuditTrail(runId: string) {
  const db = supabaseAdmin();
  const { data } = await db
    .from("agent_steps")
    .select("seq, step_type, name, content, created_at")
    .eq("run_id", runId)
    .order("seq");
  return data ?? [];
}
