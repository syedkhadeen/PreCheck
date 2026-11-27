# PreCheck — Dental denial prevention agent

PreCheck is a LangGraph **Deep Agent** that runs a dental benefits pre-check **before**
a dentist treats a patient. The front desk picks a proposed treatment plan; the agent
predicts what the plan pays vs what the patient owes, flags the denial traps that are
about to cost the practice money, retrieves the exact plan policy language, and drafts a
predetermination for human approval — logging every step as an auditable trail.

It targets the gap in existing dental RCM tools: they are **reactive** (they fight a
denial *after* it happens). PreCheck is **proactive** and **patient-facing** — it prevents
the denial at the treatment-planning moment.

## The four dental denial traps it catches

1. **Posterior composite downgrade** — plan pays white back-tooth fillings at the cheaper
   amalgam rate (short-pay, not denial).
2. **Missing-tooth clause** — plan won't replace a tooth missing before coverage began
   (usually an outright denial).
3. **Annual maximum** — plan pays only up to a yearly cap; the excess is the patient's.
4. **Predetermination required** — large procedures need pre-approval or they get denied
   after the fact.

## Stack

- **Frontend:** Next.js (App Router) + Tailwind + shadcn/ui, deployed on Vercel.
- **Agent:** `deepagents` (LangGraph Deep Agent harness, TypeScript) running inside a
  Next.js Node API route, streamed to the UI over SSE.
- **Model:** OpenAI (`OPENAI_MODEL`, default `gpt-4.1`) + `text-embedding-3-small`.
- **Backend:** Supabase Postgres (+ `pgvector` for RAG). RLS on, all access server-side
  via the service-role key.

## Architecture

```
Browser (shadcn UI)
  │  POST /api/agent (SSE)                 GET /api/precheck/[id]  (deterministic truth)
  ▼                                         ▼
Next.js API routes (Node runtime)
  │
  ├─ Deep Agent harness (deepagents.createDeepAgent)
  │    • systemPrompt = dental domain knowledge (the 4 traps + workflow)
  │    • 5 custom tools (below)
  │    • built-in planning + filesystem middleware
  │
  ├─ Deterministic engine (src/lib/dental)  ← the numbers come from HERE, not the LLM
  │    • predictCoverage()  • scanDenialRisks()
  │
  └─ Supabase (service role)
       • patients / plans / procedures_catalog / treatment_* / predeterminations
       • plan_rules (pgvector)  • agent_steps (audit trail)
```

### Custom tools

| Tool | Job |
|------|-----|
| `get_patient_plan` | Load patient, plan, proposed treatment |
| `predict_coverage` | Deterministic plan-pays / patient-owes per line (incl. downgrade + annual max) |
| `scan_denial_risks` | Check the four traps, return actionable flags |
| `retrieve_plan_rules` | **RAG** — semantic search over plan policy language (pgvector) |
| `draft_predetermination` | Draft + save a predetermination for human approval |

### Key design choice

Dollar amounts and risk flags are computed by a **deterministic engine**, not the LLM.
The agent orchestrates, explains, and drafts — but it can never hallucinate a coverage
number, because the numbers come from `predictCoverage()`. The UI panels read the same
engine directly (`GET /api/precheck/[id]`), so what the user sees is always the source of
truth, independent of the model.

## Run locally

```bash
npm install
cp .env.local.example .env.local   # fill in the four keys
# apply supabase/schema.sql in the Supabase SQL Editor
npm run seed          # synthetic data + embed RAG clauses
npm run test:logic    # deterministic engine self-check
npm run dev
```

### Environment

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1
OPENAI_EMBED_MODEL=text-embedding-3-small
```

## Demo cases (seeded)

| Patient | Trap |
|---------|------|
| Maria Lopez — Crown #30 | Annual maximum exceeded |
| James Carter — Composite #31 | Posterior composite downgrade |
| Aisha Khan — Implant #19 | Missing-tooth clause |
| Tom Nguyen — Crown #14 | Predetermination required |
