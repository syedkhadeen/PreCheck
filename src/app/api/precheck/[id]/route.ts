import { supabaseAdmin } from "@/lib/supabase/server";
import { getTreatmentContext } from "@/lib/dental/db";
import { predictCoverage } from "@/lib/dental/coverage";
import { scanDenialRisks, denialAtRisk } from "@/lib/dental/risks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Deterministic pre-check result for the UI panels. No LLM — these numbers are
// the source of truth the agent also reports.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const ctx = await getTreatmentContext(id);
    const coverage = predictCoverage(ctx.items, ctx.catalog, ctx.plan);
    const risks = scanDenialRisks(ctx.items, ctx.catalog, ctx.plan, ctx.patient);
    const at_risk = denialAtRisk(ctx.items, ctx.catalog, ctx.plan, ctx.patient);

    const { data: predet } = await supabaseAdmin()
      .from("predeterminations")
      .select("id, status, content, created_at")
      .eq("treatment_plan_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return Response.json({
      patient: ctx.patient,
      plan: {
        payer_name: ctx.plan.payer_name,
        plan_name: ctx.plan.plan_name,
        annual_max: ctx.plan.annual_max,
        used_ytd: ctx.plan.used_ytd,
      },
      coverage,
      risks,
      at_risk,
      predetermination: predet ?? null,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 404 },
    );
  }
}
