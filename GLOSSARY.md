# Glossary — dental benefits domain

The domain model behind PreCheck. Every term here maps to a field, tool, or rule in
the code.

## How a dental plan pays

- **Annual maximum** — the most a plan pays per benefit year (often $1,000–$2,000).
  Spend past it is the patient's. *(`plans.annual_max`, `plans.used_ytd`)*
- **Coverage category** — procedures fall into three tiers, each paid at a different
  percentage: **preventive** (cleanings/exams, ~100%), **basic** (fillings, ~80%),
  **major** (crowns/implants, ~50%). *(`procedures_catalog.category`, `plans.coverage`)*
- **Coinsurance** — the patient's normal share of a covered procedure (e.g. 50% of major
  work). Expected cost-sharing, not a problem.
- **Allowed amount / allowance** — the fee the plan bases its payment on, which can be
  lower than the dentist's charge. The plan pays its percentage of the *allowed* amount.
- **UCR fee** — "usual, customary, reasonable": the dentist's normal charge.
  *(`procedures_catalog.ucr_fee`, `treatment_items.fee`)*

## The claim lifecycle

- **Claim** — the bill the office sends insurance after treatment.
- **EOB (Explanation of Benefits)** — insurance's reply stating what was paid and why.
- **Predetermination** (pre-authorization / pre-approval) — asking insurance *before*
  treatment whether a procedure is covered. Locks in coverage. *(`draft_predetermination`
  tool, `predeterminations` table)*
- **Denial** — insurance pays $0 for a procedure.
- **Short-pay** — insurance pays less than expected (not zero).
- **Appeal** — contesting a denial after the fact. PreCheck's whole point is to prevent
  the denial instead of appealing it.

## The four denial traps (PreCheck's core)

- **Posterior composite downgrade** (alternate benefit) — a white (composite) filling on a
  back (posterior) tooth is paid only at the cheaper silver (amalgam) rate; the patient
  owes the difference. A short-pay, not a denial. *(`plans.rules.downgrade_map`)*
- **Missing-tooth clause** — the plan will not pay to replace a tooth that was missing
  before coverage began. Usually a full denial. *(`plans.rules.missing_tooth_clause`,
  `patients.missing_teeth`)*
- **Annual maximum reached** — the yearly cap is exhausted; the remainder is the patient's.
  Can often be avoided by phasing treatment across two benefit years.
- **Predetermination required** — a large procedure must be pre-approved or it risks denial
  after treatment. *(`plans.rules.predetermination_min`)*

## Procedures and codes

- **CDT code** — the ADA's standard code for each dental procedure (e.g. `D2740` =
  porcelain crown). *(`procedures_catalog.cdt_code`)*
- **Tooth number** — teeth are numbered 1–32. *(`treatment_items.tooth`)*
- **Anterior / posterior** — front teeth / back teeth. The downgrade rule applies to
  posterior teeth.

Procedures used in the demo:

| Code | Procedure | Category |
|------|-----------|----------|
| D1110 | Prophylaxis (cleaning), adult | preventive |
| D0120 | Periodic oral exam | preventive |
| D0274 | Bitewings, four images | preventive |
| D2140 / D2150 | Amalgam (silver) filling, 1 / 2 surfaces | basic |
| D2392 / D2393 | Resin composite (white) filling, posterior | basic |
| D4341 | Scaling and root planing (deep cleaning) | basic |
| D2740 / D2750 | Crown, ceramic / porcelain-fused-metal | major |
| D6010 / D6065 | Implant body / implant crown | major |

## Metric

- **Denial risk prevented (at-risk $)** — the insurance payment a preventable denial would
  strip: the plan's payment on any line that needs a predetermination or hits the
  missing-tooth clause. The money PreCheck protects. *(`denialAtRisk`)*
