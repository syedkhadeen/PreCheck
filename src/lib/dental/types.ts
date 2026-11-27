// Domain types shared by the deterministic coverage engine and the agent tools.

export type Category = "preventive" | "basic" | "major";

export interface Plan {
  id: string;
  payer_name: string;
  plan_name: string;
  annual_max: number;
  used_ytd: number;
  coverage: Record<Category, number>; // pay fraction per category, 0..1
  rules: {
    missing_tooth_clause?: boolean;
    predetermination_min?: number;
    downgrade_map?: Record<string, string>; // cdt -> amalgam-equivalent cdt
  };
}

export interface Procedure {
  cdt_code: string;
  description: string;
  category: Category;
  ucr_fee: number;
  downgrade_fee: number | null;
}

export interface Patient {
  id: string;
  name: string;
  coverage_start: string | null; // ISO date
  missing_teeth: number[];
}

export interface TreatmentItem {
  cdt_code: string;
  tooth: number | null;
  fee: number;
}

export interface CoverageLine {
  cdt_code: string;
  description: string;
  tooth: number | null;
  category: Category;
  fee: number;
  coverage_pct: number;
  allowed_fee: number; // amount benefits are calculated on (after downgrade)
  plan_pays: number;
  patient_owes: number;
  notes: string[];
}

export interface CoverageResult {
  lines: CoverageLine[];
  total_fee: number;
  total_plan_pays: number;
  total_patient_owes: number;
  annual_max: number;
  used_ytd: number;
  remaining_before: number;
  remaining_after: number;
}

export type RiskType =
  | "downgrade"
  | "missing_tooth"
  | "annual_max"
  | "predetermination";

export interface RiskFlag {
  type: RiskType;
  severity: "high" | "medium" | "info";
  title: string;
  affected: string[]; // human labels, e.g. "D2392 tooth 31"
  explanation: string;
  recommendation: string;
}
