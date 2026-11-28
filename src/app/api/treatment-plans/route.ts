import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { allow, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateBody = z.object({
  patient_name: z.string().trim().min(1, "Patient name required"),
  plan_id: z.string().uuid("Valid plan required"),
  missing_teeth: z.array(z.number().int().positive()).default([]),
  items: z
    .array(
      z.object({
        cdt_code: z.string().trim().min(1),
        tooth: z.number().int().positive().nullable().default(null),
        fee: z.number().nonnegative(),
      }),
    )
    .min(1, "Add at least one procedure"),
});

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

// Create a new patient + treatment plan + items from the "New pre-check" form.
export async function POST(req: Request) {
  if (!allow(clientIp(req), 10, 60_000)) {
    return Response.json({ error: "Rate limit: 10 creates per minute" }, { status: 429 });
  }
  const parsed = CreateBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }
  const { patient_name, plan_id, missing_teeth, items } = parsed.data;
  const db = supabaseAdmin();

  const { data: patient, error: pErr } = await db
    .from("patients")
    .insert({
      name: patient_name,
      plan_id,
      coverage_start: new Date().toISOString().slice(0, 10),
      missing_teeth,
    })
    .select("id")
    .single();
  if (pErr) return Response.json({ error: pErr.message }, { status: 500 });

  const label = `${items[0].cdt_code}${items.length > 1 ? ` +${items.length - 1} more` : ""}`;
  const { data: tp, error: tErr } = await db
    .from("treatment_plans")
    .insert({ patient_id: patient.id, label })
    .select("id")
    .single();
  if (tErr) return Response.json({ error: tErr.message }, { status: 500 });

  const { error: iErr } = await db
    .from("treatment_items")
    .insert(items.map((i) => ({ treatment_plan_id: tp.id, ...i })));
  if (iErr) return Response.json({ error: iErr.message }, { status: 500 });

  return Response.json({ id: tp.id });
}
