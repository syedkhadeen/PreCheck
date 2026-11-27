// Deterministic coverage engine. No LLM, no network — the numbers the agent
// reports come from here, so they are correct by construction.
import type {
  CoverageLine,
  CoverageResult,
  Plan,
  Procedure,
  TreatmentItem,
} from "./types";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Compute what the plan pays vs what the patient owes, line by line, applying
 * posterior-composite downgrades and the remaining annual maximum in order.
 */
export function predictCoverage(
  items: TreatmentItem[],
  catalog: Record<string, Procedure>,
  plan: Plan,
): CoverageResult {
  const remainingStart = Math.max(plan.annual_max - plan.used_ytd, 0);
  let remaining = remainingStart;

  const lines: CoverageLine[] = items.map((item) => {
    const proc = catalog[item.cdt_code];
    if (!proc) throw new Error(`Unknown CDT code: ${item.cdt_code}`);

    const pct = plan.coverage[proc.category];
    const notes: string[] = [];

    // Downgrade: benefits calculated on the amalgam-equivalent allowance.
    const downgradeTo = plan.rules.downgrade_map?.[item.cdt_code];
    let allowed = item.fee;
    if (downgradeTo) {
      const alt = catalog[downgradeTo];
      const allowance = alt ? alt.ucr_fee : proc.downgrade_fee ?? item.fee;
      allowed = Math.min(allowance, item.fee);
      notes.push(
        `Downgraded to ${downgradeTo} allowance ($${allowed}); difference is patient responsibility.`,
      );
    }

    const uncapped = round2(allowed * pct);
    const planPays = round2(Math.min(uncapped, remaining));
    if (planPays < uncapped) {
      notes.push(
        `Annual maximum reached — plan would pay $${uncapped} but only $${round2(remaining)} of benefit remains.`,
      );
    }
    remaining = round2(remaining - planPays);
    const patientOwes = round2(item.fee - planPays);

    return {
      cdt_code: item.cdt_code,
      description: proc.description,
      tooth: item.tooth,
      category: proc.category,
      fee: item.fee,
      coverage_pct: pct,
      allowed_fee: allowed,
      plan_pays: planPays,
      patient_owes: patientOwes,
      notes,
    };
  });

  const total_fee = round2(lines.reduce((s, l) => s + l.fee, 0));
  const total_plan_pays = round2(lines.reduce((s, l) => s + l.plan_pays, 0));
  const total_patient_owes = round2(lines.reduce((s, l) => s + l.patient_owes, 0));

  return {
    lines,
    total_fee,
    total_plan_pays,
    total_patient_owes,
    annual_max: plan.annual_max,
    used_ytd: plan.used_ytd,
    remaining_before: remainingStart,
    remaining_after: remaining,
  };
}
