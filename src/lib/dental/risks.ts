// Deterministic denial-trap scanner. Each of the four dental traps is checked
// against structured plan rules + patient data, producing actionable flags.
import { predictCoverage } from "./coverage";
import type {
  Patient,
  Plan,
  Procedure,
  RiskFlag,
  TreatmentItem,
} from "./types";

function label(item: TreatmentItem): string {
  return item.tooth ? `${item.cdt_code} tooth ${item.tooth}` : item.cdt_code;
}

/**
 * Insurance dollars a preventable denial would strip: the plan's payment on any
 * line that needs a predetermination or hits the missing-tooth clause. This is
 * the money PreCheck protects (downgrade/annual-max are short-pays, not denials,
 * so they are already in patient_owes and excluded here).
 */
export function denialAtRisk(
  items: TreatmentItem[],
  catalog: Record<string, Procedure>,
  plan: Plan,
  patient: Patient,
): number {
  const cov = predictCoverage(items, catalog, plan);
  const min = plan.rules.predetermination_min;
  let atRisk = 0;
  items.forEach((item, idx) => {
    const proc = catalog[item.cdt_code];
    const needsPredet =
      min != null && proc?.category === "major" && item.fee > min;
    const missingTooth =
      !!plan.rules.missing_tooth_clause &&
      item.tooth != null &&
      patient.missing_teeth.includes(item.tooth);
    if (needsPredet || missingTooth) atRisk += cov.lines[idx].plan_pays;
  });
  return Math.round(atRisk * 100) / 100;
}

export function scanDenialRisks(
  items: TreatmentItem[],
  catalog: Record<string, Procedure>,
  plan: Plan,
  patient: Patient,
): RiskFlag[] {
  const flags: RiskFlag[] = [];

  // 1. Posterior composite downgrade.
  const downgraded = items.filter((i) => plan.rules.downgrade_map?.[i.cdt_code]);
  if (downgraded.length) {
    flags.push({
      type: "downgrade",
      severity: "medium",
      title: "Posterior composite downgrade",
      affected: downgraded.map(label),
      explanation:
        "This plan pays posterior composite fillings at the cheaper amalgam rate. The claim will be short-paid, not denied.",
      recommendation:
        "Tell the patient the out-of-pocket difference up front, or discuss amalgam as the covered alternative.",
    });
  }

  // 2. Missing-tooth clause (replacing a tooth missing before coverage began).
  if (plan.rules.missing_tooth_clause) {
    const missing = items.filter(
      (i) => i.tooth != null && patient.missing_teeth.includes(i.tooth),
    );
    if (missing.length) {
      flags.push({
        type: "missing_tooth",
        severity: "high",
        title: "Missing-tooth clause, likely denial",
        affected: missing.map(label),
        explanation:
          "The plan will not pay to replace a tooth that was missing before the patient's coverage start date. This work will likely be denied outright.",
        recommendation:
          "Verify the extraction date. If the tooth was lost while covered, appeal with proof. Otherwise quote the patient as self-pay before treating.",
      });
    }
  }

  // 3. Annual maximum reached (coverage curtailed on at least one line).
  const cov = predictCoverage(items, catalog, plan);
  const maxHit = cov.lines.some((l) =>
    l.notes.some((n) => n.includes("Annual maximum reached")),
  );
  if (maxHit) {
    flags.push({
      type: "annual_max",
      severity: "high",
      title: "Annual maximum will be exceeded",
      affected: [`$${cov.remaining_before} of $${plan.annual_max} remaining`],
      explanation:
        "The plan's remaining annual benefit is too low to cover this treatment at the normal rate. The excess is the patient's responsibility.",
      recommendation:
        "Offer to phase elective treatment across two benefit years, or quote the patient the uncovered balance now.",
    });
  }

  // 4. Predetermination recommended (single major procedure over threshold).
  const min = plan.rules.predetermination_min;
  if (min != null) {
    const big = items.filter((i) => {
      const proc = catalog[i.cdt_code];
      return proc?.category === "major" && i.fee > min;
    });
    if (big.length) {
      flags.push({
        type: "predetermination",
        severity: "medium",
        title: "Predetermination recommended",
        affected: big.map(label),
        explanation: `Single procedures over $${min} should be pre-approved. Skipping this is a common cause of after-the-fact denials.`,
        recommendation:
          "Submit a predetermination with radiographs and a narrative before treatment to lock in coverage.",
      });
    }
  }

  return flags;
}
