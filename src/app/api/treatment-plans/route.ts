import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = supabaseAdmin();
  const { data: tps, error } = await db
    .from("treatment_plans")
    .select("id, label, patient_id")
    .order("created_at");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const patientIds = [...new Set((tps ?? []).map((t) => t.patient_id))];
  const { data: patients } = await db
    .from("patients")
    .select("id, name, plan_id")
    .in("id", patientIds.length ? patientIds : ["__none__"]);
  const planIds = [...new Set((patients ?? []).map((p) => p.plan_id))];
  const { data: plans } = await db
    .from("plans")
    .select("id, payer_name")
    .in("id", planIds.length ? planIds : ["__none__"]);

  const pById = new Map((patients ?? []).map((p) => [p.id, p]));
  const planById = new Map((plans ?? []).map((p) => [p.id, p]));

  const list = (tps ?? []).map((t) => {
    const patient = pById.get(t.patient_id);
    const plan = patient ? planById.get(patient.plan_id) : undefined;
    return {
      id: t.id,
      label: t.label,
      patient_name: patient?.name ?? "Unknown",
      payer: plan?.payer_name ?? "Unknown",
    };
  });

  return Response.json({ treatment_plans: list });
}
