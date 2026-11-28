# PreCheck — submission note

## The problem

Dental practices lose real money to insurance denials and short-pays that were
**completely predictable** at the moment of treatment planning. The front desk quotes a
patient, the dentist does the work, and weeks later the plan pays less than expected —
because of a downgrade clause, a missing-tooth exclusion, an exhausted annual maximum, or
a skipped predetermination. The patient is surprised and angry, and the practice eats the
loss or spends hours appealing.

There is a crowded market of tools that fight denials **after** they happen (Elva,
ClaimHawk, Remit, dentalappeal.ai, and others). I deliberately went the other way:
**prevent the denial before treatment, and make the patient's real cost clear up front.**
Every one of those competitors is reactive and back-office; none sits in the
treatment-planning conversation. That is the gap — and it maps directly onto Z360's own
patient-facing, front-desk DNA.

Scope was kept tight on purpose: one workflow (new-patient / treatment pre-check for a
dental office), done well.

## How the harness is designed

PreCheck is a LangGraph Deep Agent (`deepagents`, TypeScript) running inside a Next.js
Node API route and streamed to the UI over Server-Sent Events.

The core design decision: **the LLM never produces a dollar amount.** Coverage math and
risk detection live in a small deterministic engine (`predictCoverage`, `scanDenialRisks`).
The agent plans the workflow, calls tools, retrieves policy language, drafts the
predetermination, and writes the patient-facing summary — but every number it reports comes
from a tool, correct by construction. The UI panels call that same engine directly, so what
the grader sees on screen is the source of truth, not model output.

Five custom tools give the agent its hands:

- `get_patient_plan`, `predict_coverage`, `scan_denial_risks` — load + reason over the plan.
- `retrieve_plan_rules` — **RAG** over plan policy language stored in Supabase `pgvector`,
  so the agent quotes the actual clause when it explains a risk.
- `draft_predetermination` — writes a draft to the database for a human to approve.

Domain knowledge (the four dental traps, the workflow order, the "never invent numbers"
rule) lives in the system prompt. Every tool call and result is written to an `agent_steps`
audit table and streamed live to the UI — mirroring Z360's own "task completion with a
click-by-click audit trail" value proposition. A human-approval gate (draft → approved)
keeps a person in the loop before anything is "filed."

## What it does (demo flow)

Pick a proposed treatment plan → watch the agent plan, call tools, and run RAG in a live
activity feed → get a patient cost sheet (plan pays vs patient owes, per line), a ranked
list of denial risks with the exact policy language and the recommended action, and a
drafted predetermination you can approve. Four seeded cases each trigger a different trap.

## Engineering decisions and tradeoffs

- **Single TypeScript deploy, not a split Python service.** `deepagents` ships a JS build,
  so the whole thing runs in Next.js API routes on one Vercel deployment — far less to break
  over a weekend than a separate LangGraph Python server.
- **Dropped an LLM "verifier" subagent I first built.** It re-ran the same deterministic
  tool (adding latency and a real bug — an isolated subagent can't see the treatment id) for
  zero safety, because the numbers are already deterministic. Removing it was the correct
  call; the harness keeps planning, built-in subagent capability, five tools, RAG, audit, and
  the approval gate.
- **Approval as a DB status flip, not a LangGraph interrupt/resume.** Interrupt+resume across
  stateless serverless needs a persistent checkpointer and re-entrant requests — complexity
  with no extra user-visible value for this demo.

### Data provenance (hybrid)

Real where a public source exists, synthetic where it legally or physically must be:

- **Real:** CDT procedure codes + nomenclature (ADA Current Dental Terminology), benefit
  categories (preventive / basic / major), and fees calibrated to published private-practice
  averages (FAIR Health, ADA fee-survey ranges).
- **Synthetic:** patient records (PHI — illegal to use real ones) and the specific plan
  parameters + rule clauses (real downgrade / missing-tooth / annual-max / predetermination
  terms live in private payer contracts, not in any dataset). Payer names are real brands
  with fictional attached terms.
- Public dental datasets (e.g. Medicaid paid amounts) reflect Medicaid, not private-practice
  fees, so they are deliberately not imported raw.

### Known limits / failure modes

- Plan rules are a small curated set, not real payer contracts.
- Agent runs are ~10–16s; comfortably inside Vercel's 60s function limit, but a much larger
  treatment plan could push it.
- No auth: the demo is intentionally open so it can be tested without a setup call.
- Rate limiting is a best-effort in-memory per-IP limiter (5 agent runs/min, 10 creates/min).
  On serverless it is per-instance and resets on cold start; production should use a shared
  store (@upstash/ratelimit + Redis). Keys are server-only and DB access is parameterized via
  supabase-js, so secrets never reach the browser and there is no SQL-injection surface.

## Time

About one focused day of work: scope + domain modeling, the deterministic engine, the five
tools and the harness, the UI, RAG, and deployment.

## What I'd build next with more time

- **Denial-pattern coaching** across the practice's history ("you keep losing $X to posterior
  composite downgrades — change this one habit").
- **Real payer rules** ingested from plan PDFs into the RAG store, with per-payer attachment
  requirements for the predetermination.
- **Write-back** to the practice management system / eligibility API instead of synthetic data.
- Auth + multi-practice tenancy, and tracking predetermination outcomes to measure prevented
  denials in dollars.
