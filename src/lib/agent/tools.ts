import "server-only";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  getTreatmentContext,
  matchPlanRules,
  insertPredetermination,
} from "@/lib/dental/db";
import { predictCoverage } from "@/lib/dental/coverage";
import { scanDenialRisks } from "@/lib/dental/risks";

const tpInput = z.object({
  treatment_plan_id: z.string().describe("UUID of the treatment plan to analyze"),
});

export const getPatientPlan = tool(
  async ({ treatment_plan_id }) => {
    const ctx = await getTreatmentContext(treatment_plan_id);
    return JSON.stringify({
      patient: {
        name: ctx.patient.name,
        coverage_start: ctx.patient.coverage_start,
        missing_teeth: ctx.patient.missing_teeth,
      },
      plan: {
        payer: ctx.plan.payer_name,
        plan: ctx.plan.plan_name,
        annual_max: ctx.plan.annual_max,
        used_ytd: ctx.plan.used_ytd,
        coverage: ctx.plan.coverage,
        rules: ctx.plan.rules,
      },
      items: ctx.items,
    });
  },
  {
    name: "get_patient_plan",
    description:
      "Load the patient, their dental plan (annual max, coverage %, rule flags) and the proposed treatment items for a treatment plan.",
    schema: tpInput,
  },
);

export const predictCoverageTool = tool(
  async ({ treatment_plan_id }) => {
    const ctx = await getTreatmentContext(treatment_plan_id);
    return JSON.stringify(predictCoverage(ctx.items, ctx.catalog, ctx.plan));
  },
  {
    name: "predict_coverage",
    description:
      "Deterministically compute, per procedure, what the plan pays vs what the patient owes, applying posterior-composite downgrades and the remaining annual maximum. Returns exact dollar amounts.",
    schema: tpInput,
  },
);

export const scanDenialRisksTool = tool(
  async ({ treatment_plan_id }) => {
    const ctx = await getTreatmentContext(treatment_plan_id);
    return JSON.stringify(
      scanDenialRisks(ctx.items, ctx.catalog, ctx.plan, ctx.patient),
    );
  },
  {
    name: "scan_denial_risks",
    description:
      "Check the proposed treatment against the four dental denial traps: posterior-composite downgrade, missing-tooth clause, annual-maximum exceeded, and predetermination-required. Returns actionable risk flags.",
    schema: tpInput,
  },
);

export const retrievePlanRulesTool = tool(
  async ({ treatment_plan_id, query }) => {
    const ctx = await getTreatmentContext(treatment_plan_id);
    const clauses = await matchPlanRules(query, ctx.plan.id);
    return JSON.stringify(clauses);
  },
  {
    name: "retrieve_plan_rules",
    description:
      "Retrieve the most relevant plan policy language (via semantic search) to quote when explaining a coverage decision or risk to the patient. Use a natural-language query describing the issue.",
    schema: tpInput.extend({
      query: z
        .string()
        .describe("What to look up, e.g. 'posterior composite downgrade rule'"),
    }),
  },
);

export const draftPredeterminationTool = tool(
  async ({ treatment_plan_id }) => {
    const ctx = await getTreatmentContext(treatment_plan_id);
    const coverage = predictCoverage(ctx.items, ctx.catalog, ctx.plan);
    const risks = scanDenialRisks(ctx.items, ctx.catalog, ctx.plan, ctx.patient);

    const content = {
      payer: ctx.plan.payer_name,
      plan: ctx.plan.plan_name,
      patient: ctx.patient.name,
      procedures: ctx.items.map((i) => ({
        cdt_code: i.cdt_code,
        tooth: i.tooth,
        fee: i.fee,
      })),
      estimated_plan_pays: coverage.total_plan_pays,
      estimated_patient_owes: coverage.total_patient_owes,
      flags: risks.map((r) => r.title),
      requested_attachments: [
        "Pre-operative periapical / bitewing radiograph",
        "Clinical narrative of medical necessity",
      ],
      narrative:
        `Predetermination requested for ${ctx.patient.name} under ${ctx.plan.payer_name} ${ctx.plan.plan_name}. ` +
        `Proposed: ${ctx.items.map((i) => `${i.cdt_code}${i.tooth ? ` (tooth ${i.tooth})` : ""}`).join(", ")}. ` +
        `Please confirm benefits and member responsibility prior to treatment.`,
      status: "draft",
    };

    const saved = await insertPredetermination(treatment_plan_id, content);
    return JSON.stringify({ predetermination_id: saved.id, ...content });
  },
  {
    name: "draft_predetermination",
    description:
      "Draft a predetermination-of-benefits request for this treatment plan and save it as a draft for human approval. Use when a procedure should be pre-approved before treatment.",
    schema: tpInput,
  },
);

export const dentalTools = [
  getPatientPlan,
  predictCoverageTool,
  scanDenialRisksTool,
  retrievePlanRulesTool,
  draftPredeterminationTool,
];
