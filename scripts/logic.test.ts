/**
 * Assert-based self-check for the deterministic coverage + risk engine.
 * Run: npm run test:logic   (no DB, no network)
 */
import assert from "node:assert/strict";
import { predictCoverage } from "../src/lib/dental/coverage";
import { scanDenialRisks, denialAtRisk } from "../src/lib/dental/risks";
import { allow } from "../src/lib/rate-limit";
import type { Patient, Plan, Procedure } from "../src/lib/dental/types";

const catalog: Record<string, Procedure> = {
  D2150: { cdt_code: "D2150", description: "Amalgam 2s", category: "basic", ucr_fee: 175, downgrade_fee: null },
  D2392: { cdt_code: "D2392", description: "Composite 2s post", category: "basic", ucr_fee: 250, downgrade_fee: 175 },
  D2740: { cdt_code: "D2740", description: "Crown ceramic", category: "major", ucr_fee: 1400, downgrade_fee: null },
  D2750: { cdt_code: "D2750", description: "Crown PFM", category: "major", ucr_fee: 1250, downgrade_fee: null },
  D6010: { cdt_code: "D6010", description: "Implant body", category: "major", ucr_fee: 2200, downgrade_fee: null },
  D6065: { cdt_code: "D6065", description: "Implant crown", category: "major", ucr_fee: 1600, downgrade_fee: null },
};

const delta: Plan = {
  id: "delta", payer_name: "Delta", plan_name: "PPO", annual_max: 1500, used_ytd: 1200,
  coverage: { preventive: 1, basic: 0.8, major: 0.5 },
  rules: { missing_tooth_clause: true, predetermination_min: 500, downgrade_map: { D2392: "D2150" } },
};
const cigna: Plan = {
  id: "cigna", payer_name: "Cigna", plan_name: "DPPO", annual_max: 2000, used_ytd: 300,
  coverage: { preventive: 1, basic: 0.8, major: 0.5 },
  rules: { missing_tooth_clause: true, predetermination_min: 700, downgrade_map: { D2392: "D2150" } },
};
const aetna: Plan = {
  id: "aetna", payer_name: "Aetna", plan_name: "PPO", annual_max: 1250, used_ytd: 0,
  coverage: { preventive: 1, basic: 0.5, major: 0.5 },
  rules: { missing_tooth_clause: false, predetermination_min: 400, downgrade_map: {} },
};

const noMissing = (id: string, name: string): Patient => ({ id, name, coverage_start: "2021-01-01", missing_teeth: [] });

// Case 1 — annual max: Delta 1200/1500, crown 1400 @50% = 700 uncapped, 300 left.
{
  const items = [{ cdt_code: "D2740", tooth: 30, fee: 1400 }];
  const cov = predictCoverage(items, catalog, delta);
  assert.equal(cov.lines[0].plan_pays, 300, "max-capped plan pays remaining");
  assert.equal(cov.lines[0].patient_owes, 1100);
  assert.equal(cov.remaining_after, 0);
  const flags = scanDenialRisks(items, catalog, delta, noMissing("m", "Maria")).map((f) => f.type);
  assert.ok(flags.includes("annual_max"), "annual_max flagged");
  assert.ok(flags.includes("predetermination"), "predetermination flagged");
}

// Case 2 — downgrade: Cigna composite 250 -> amalgam allowance 175 @80% = 140.
{
  const items = [{ cdt_code: "D2392", tooth: 31, fee: 250 }];
  const cov = predictCoverage(items, catalog, cigna);
  assert.equal(cov.lines[0].allowed_fee, 175, "downgraded allowance");
  assert.equal(cov.lines[0].plan_pays, 140);
  assert.equal(cov.lines[0].patient_owes, 110);
  const flags = scanDenialRisks(items, catalog, cigna, noMissing("j", "James")).map((f) => f.type);
  assert.ok(flags.includes("downgrade"), "downgrade flagged");
  assert.ok(!flags.includes("annual_max"), "no annual_max when benefit remains");
}

// Case 3 — missing tooth: Delta, implant on tooth 19 that was pre-missing.
{
  const patient: Patient = { id: "a", name: "Aisha", coverage_start: "2025-01-01", missing_teeth: [19] };
  const items = [
    { cdt_code: "D6010", tooth: 19, fee: 2200 },
    { cdt_code: "D6065", tooth: 19, fee: 1600 },
  ];
  const flags = scanDenialRisks(items, catalog, delta, patient).map((f) => f.type);
  assert.ok(flags.includes("missing_tooth"), "missing_tooth flagged");
}

// Case 4 — predetermination happy path: Aetna fresh max, crown 1250 @50% = 625.
{
  const items = [{ cdt_code: "D2750", tooth: 14, fee: 1250 }];
  const cov = predictCoverage(items, catalog, aetna);
  assert.equal(cov.lines[0].plan_pays, 625);
  assert.equal(cov.lines[0].patient_owes, 625);
  const flags = scanDenialRisks(items, catalog, aetna, noMissing("t", "Tom")).map((f) => f.type);
  assert.deepEqual(flags.sort(), ["predetermination"], "only predetermination, no other traps");
  // Crown needs predetermination: the $625 plan payment is the denial risk prevented.
  assert.equal(denialAtRisk(items, catalog, aetna, noMissing("t", "Tom")), 625, "at-risk = plan pays on predet line");
}

// at-risk = 0 when no denial-type trap (downgrade is a short-pay, not a denial).
{
  const items = [{ cdt_code: "D2392", tooth: 31, fee: 250 }];
  assert.equal(denialAtRisk(items, catalog, cigna, noMissing("j", "James")), 0, "downgrade is not denial risk");
}

// Rate limiter: first `limit` calls allowed, next blocked (same window).
{
  const ip = "1.2.3.4";
  for (let i = 0; i < 5; i++) assert.equal(allow(ip, 5, 60_000), true, `call ${i + 1} allowed`);
  assert.equal(allow(ip, 5, 60_000), false, "6th call blocked");
  assert.equal(allow("9.9.9.9", 5, 60_000), true, "different ip unaffected");
}

console.log("logic.test.ts: all assertions passed ✓");
