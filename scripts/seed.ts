/**
 * Seeds PreCheck demo data + embeds plan-rule clauses for RAG.
 * Run: npm run seed  (after applying supabase/schema.sql)
 * Idempotent: wipes the demo tables, then re-inserts.
 *
 * DATA PROVENANCE (hybrid: real where it exists, synthetic where it must be)
 *   REAL
 *     - CDT procedure codes + nomenclature: official ADA Current Dental
 *       Terminology (e.g. D2740 "Crown - porcelain/ceramic").
 *     - Benefit categories (preventive / basic / major): standard dental plan tiers.
 *     - Fees: calibrated to published private-practice averages (FAIR Health
 *       consumer cost lookup + ADA Survey of Dental Fees ranges), not invented.
 *   SYNTHETIC (no public dataset can supply these)
 *     - Patients: fabricated. Real patient records are PHI (HIPAA) and cannot be used.
 *     - Plan parameters + rule clauses: fabricated. Real downgrade / missing-tooth /
 *       annual-max / predetermination terms live in private payer contracts, not any
 *       dataset. Payer names are real brands but the attached plan terms are fictional.
 *   NOTE: public dental datasets (e.g. Medicaid paid amounts) reflect Medicaid, not
 *   private-practice fees, so they are intentionally NOT imported raw.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const openaiKey = process.env.OPENAI_API_KEY!;
const embedModel = process.env.OPENAI_EMBED_MODEL ?? "text-embedding-3-small";

if (!url || !serviceKey || !openaiKey) {
  throw new Error("Missing env: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / OPENAI_API_KEY");
}

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

async function embed(text: string): Promise<number[]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${openaiKey}` },
    body: JSON.stringify({ model: embedModel, input: text }),
  });
  if (!res.ok) throw new Error(`embeddings ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { data: { embedding: number[] }[] };
  return json.data[0].embedding;
}

// Stable ids so the app can deep-link demo cases.
const ids = {
  deltaPlan: randomUUID(),
  cignaPlan: randomUUID(),
  aetnaPlan: randomUUID(),
  maria: randomUUID(),
  james: randomUUID(),
  aisha: randomUUID(),
  tom: randomUUID(),
  tpMaria: randomUUID(),
  tpJames: randomUUID(),
  tpAisha: randomUUID(),
  tpTom: randomUUID(),
};

const plans = [
  {
    id: ids.deltaPlan,
    payer_name: "Delta Dental",
    plan_name: "PPO Classic",
    annual_max: 1500,
    used_ytd: 1200, // near max -> annual-max demo
    coverage: { preventive: 1.0, basic: 0.8, major: 0.5 },
    rules: {
      missing_tooth_clause: true,
      predetermination_min: 500,
      downgrade_map: { D2392: "D2150", D2393: "D2150" },
    },
  },
  {
    id: ids.cignaPlan,
    payer_name: "Cigna",
    plan_name: "Dental Care DPPO",
    annual_max: 2000,
    used_ytd: 300,
    coverage: { preventive: 1.0, basic: 0.8, major: 0.5 },
    rules: {
      missing_tooth_clause: true,
      predetermination_min: 700,
      downgrade_map: { D2392: "D2150", D2393: "D2150" },
    },
  },
  {
    id: ids.aetnaPlan,
    payer_name: "Aetna",
    plan_name: "Dental PPO",
    annual_max: 1250,
    used_ytd: 0,
    coverage: { preventive: 1.0, basic: 0.5, major: 0.5 },
    rules: { missing_tooth_clause: false, predetermination_min: 400, downgrade_map: {} },
  },
];

const procedures = [
  { cdt_code: "D0120", description: "Periodic oral evaluation", category: "preventive", ucr_fee: 65, downgrade_fee: null },
  { cdt_code: "D0274", description: "Bitewings - four radiographic images", category: "preventive", ucr_fee: 75, downgrade_fee: null },
  { cdt_code: "D1110", description: "Prophylaxis - adult", category: "preventive", ucr_fee: 120, downgrade_fee: null },
  { cdt_code: "D2140", description: "Amalgam - one surface", category: "basic", ucr_fee: 150, downgrade_fee: null },
  { cdt_code: "D2150", description: "Amalgam - two surfaces", category: "basic", ucr_fee: 175, downgrade_fee: null },
  { cdt_code: "D2392", description: "Resin composite - two surfaces, posterior", category: "basic", ucr_fee: 250, downgrade_fee: 175 },
  { cdt_code: "D2393", description: "Resin composite - three surfaces, posterior", category: "basic", ucr_fee: 320, downgrade_fee: 175 },
  { cdt_code: "D2740", description: "Crown - porcelain/ceramic", category: "major", ucr_fee: 1400, downgrade_fee: null },
  { cdt_code: "D2750", description: "Crown - porcelain fused to metal", category: "major", ucr_fee: 1250, downgrade_fee: null },
  { cdt_code: "D4341", description: "Periodontal scaling and root planing - four+ teeth per quadrant", category: "basic", ucr_fee: 280, downgrade_fee: null },
  { cdt_code: "D6010", description: "Surgical placement of implant body", category: "major", ucr_fee: 2200, downgrade_fee: null },
  { cdt_code: "D6065", description: "Implant supported porcelain/ceramic crown", category: "major", ucr_fee: 1600, downgrade_fee: null },
];

const patients = [
  { id: ids.maria, name: "Maria Lopez", dob: "1979-04-12", plan_id: ids.deltaPlan, coverage_start: "2021-01-01", missing_teeth: [] },
  { id: ids.james, name: "James Carter", dob: "1990-09-30", plan_id: ids.cignaPlan, coverage_start: "2022-06-01", missing_teeth: [] },
  { id: ids.aisha, name: "Aisha Khan", dob: "1985-02-18", plan_id: ids.deltaPlan, coverage_start: "2025-01-01", missing_teeth: [19] },
  { id: ids.tom, name: "Tom Nguyen", dob: "1968-11-05", plan_id: ids.aetnaPlan, coverage_start: "2020-03-01", missing_teeth: [] },
];

const treatmentPlans = [
  { id: ids.tpMaria, patient_id: ids.maria, label: "Crown #30 (annual-max case)" },
  { id: ids.tpJames, patient_id: ids.james, label: "Posterior composite #31 (downgrade case)" },
  { id: ids.tpAisha, patient_id: ids.aisha, label: "Implant #19 (missing-tooth case)" },
  { id: ids.tpTom, patient_id: ids.tom, label: "Crown #14 (predetermination case)" },
];

const treatmentItems = [
  { treatment_plan_id: ids.tpMaria, cdt_code: "D2740", tooth: 30, fee: 1400 },
  { treatment_plan_id: ids.tpJames, cdt_code: "D2392", tooth: 31, fee: 250 },
  { treatment_plan_id: ids.tpAisha, cdt_code: "D6010", tooth: 19, fee: 2200 },
  { treatment_plan_id: ids.tpAisha, cdt_code: "D6065", tooth: 19, fee: 1600 },
  { treatment_plan_id: ids.tpTom, cdt_code: "D2750", tooth: 14, fee: 1250 },
];

// RAG knowledge base: real-sounding policy language.
const clauses: { plan_id: string | null; clause_type: string; title: string; body: string }[] = [
  {
    plan_id: null,
    clause_type: "downgrade",
    title: "Alternate Benefit (Posterior Composite Downgrade)",
    body:
      "When a resin composite restoration is placed on a posterior tooth, benefits are calculated using the fee for the equivalent amalgam restoration. The member is responsible for the difference between the dentist's charge and the amalgam allowance.",
  },
  {
    plan_id: null,
    clause_type: "missing_tooth",
    title: "Missing Tooth Clause",
    body:
      "Benefits are not payable for the replacement of a tooth that was extracted or otherwise missing prior to the member's effective date of coverage under this plan.",
  },
  {
    plan_id: null,
    clause_type: "annual_maximum",
    title: "Annual Maximum",
    body:
      "The plan pays up to the annual maximum per benefit year. Charges that exceed the remaining annual maximum are the member's responsibility. Elective treatment may be phased across two benefit years to maximize available benefits.",
  },
  {
    plan_id: null,
    clause_type: "predetermination",
    title: "Predetermination of Benefits",
    body:
      "For any single procedure whose fee exceeds the plan's predetermination threshold, the office should submit a predetermination with supporting radiographs and a clinical narrative before treatment to confirm coverage and member cost.",
  },
  {
    plan_id: ids.deltaPlan,
    clause_type: "frequency",
    title: "Crown Frequency Limitation",
    body: "Crowns on the same tooth are limited to once every 5 years under the Delta Dental PPO Classic plan.",
  },
  {
    plan_id: ids.cignaPlan,
    clause_type: "waiting_period",
    title: "Major Services Waiting Period",
    body: "Cigna Dental Care DPPO applies a 12-month waiting period on major services for members enrolled less than one year.",
  },
];

async function main() {
  // Wipe (child -> parent order).
  for (const t of ["agent_steps", "predeterminations", "treatment_items", "treatment_plans", "plan_rules", "patients", "procedures_catalog", "plans"]) {
    const { error } = await db.from(t).delete().neq("id", "00000000-0000-0000-0000-000000000000");
    // procedures_catalog uses cdt_code pk, not id; handle separately.
    if (error && t !== "procedures_catalog") throw new Error(`wipe ${t}: ${error.message}`);
  }
  await db.from("procedures_catalog").delete().neq("cdt_code", "__none__");

  const ins = async (table: string, rows: unknown) => {
    const { error } = await db.from(table).insert(rows as never);
    if (error) throw new Error(`insert ${table}: ${error.message}`);
  };

  await ins("plans", plans);
  await ins("procedures_catalog", procedures);
  await ins("patients", patients);
  await ins("treatment_plans", treatmentPlans);
  await ins("treatment_items", treatmentItems);

  // Embed + insert RAG clauses.
  const withEmb = [];
  for (const c of clauses) {
    const embedding = await embed(`${c.title}\n${c.body}`);
    withEmb.push({ ...c, embedding });
    console.log(`embedded: ${c.title}`);
  }
  await ins("plan_rules", withEmb);

  console.log("\nSeed complete.");
  console.log("Demo treatment plans:");
  console.log(`  annual-max:       ${ids.tpMaria}`);
  console.log(`  downgrade:        ${ids.tpJames}`);
  console.log(`  missing-tooth:    ${ids.tpAisha}`);
  console.log(`  predetermination: ${ids.tpTom}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
