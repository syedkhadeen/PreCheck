-- PreCheck schema. Run once in Supabase SQL Editor.
-- All access is server-side via the service-role key, so RLS stays ON with no
-- public policies (anon is denied; service role bypasses RLS).

create extension if not exists vector;

-- Payers / plans ------------------------------------------------------------
create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  payer_name text not null,
  plan_name text not null,
  annual_max numeric not null,
  used_ytd numeric not null default 0,
  -- coverage % by category, e.g. {"preventive":1.0,"basic":0.8,"major":0.5}
  coverage jsonb not null,
  -- rule flags, e.g.
  -- {"missing_tooth_clause":true,"predetermination_min":500,
  --  "downgrade_map":{"D2392":"D2140","D2393":"D2140","D2394":"D2150"}}
  rules jsonb not null default '{}'::jsonb
);

-- Office procedure catalog (CDT code, category, usual fee) -------------------
create table if not exists procedures_catalog (
  cdt_code text primary key,
  description text not null,
  category text not null check (category in ('preventive','basic','major')),
  ucr_fee numeric not null,
  -- for composites subject to amalgam downgrade: the amalgam-equivalent fee
  downgrade_fee numeric
);

-- Patients ------------------------------------------------------------------
create table if not exists patients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  dob date,
  plan_id uuid references plans(id) on delete set null,
  coverage_start date,          -- when current plan coverage began
  missing_teeth int[] not null default '{}' -- teeth already missing (missing-tooth clause)
);

-- Proposed treatment --------------------------------------------------------
create table if not exists treatment_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  label text,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists treatment_items (
  id uuid primary key default gen_random_uuid(),
  treatment_plan_id uuid references treatment_plans(id) on delete cascade,
  cdt_code text not null references procedures_catalog(cdt_code),
  tooth int,
  fee numeric not null
);

-- RAG knowledge base: plan policy language ----------------------------------
create table if not exists plan_rules (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid references plans(id) on delete cascade, -- null = general rule
  clause_type text not null,
  title text not null,
  body text not null,
  embedding vector(1536)
);

-- Pre-determination requests the agent drafts -------------------------------
create table if not exists predeterminations (
  id uuid primary key default gen_random_uuid(),
  treatment_plan_id uuid references treatment_plans(id) on delete cascade,
  content jsonb not null,
  status text not null default 'draft', -- draft | approved
  created_at timestamptz not null default now()
);

-- Audit trail: every agent step ---------------------------------------------
create table if not exists agent_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  treatment_plan_id uuid,
  seq int not null,
  step_type text not null,  -- plan | tool_call | tool_result | subagent | decision | final
  name text,
  content jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_steps_run_idx on agent_steps(run_id, seq);

-- Vector search over plan_rules (general rules + the patient's own plan) -----
create or replace function match_plan_rules(
  query_embedding vector(1536),
  match_plan_id uuid,
  match_count int default 5
)
returns table (id uuid, plan_id uuid, clause_type text, title text, body text, similarity float)
language sql stable as $$
  select pr.id, pr.plan_id, pr.clause_type, pr.title, pr.body,
         1 - (pr.embedding <=> query_embedding) as similarity
  from plan_rules pr
  where pr.embedding is not null
    and (pr.plan_id is null or pr.plan_id = match_plan_id)
  order by pr.embedding <=> query_embedding
  limit match_count;
$$;

-- RLS on, no public policies (server-only via service role) ------------------
alter table plans enable row level security;
alter table procedures_catalog enable row level security;
alter table patients enable row level security;
alter table treatment_plans enable row level security;
alter table treatment_items enable row level security;
alter table plan_rules enable row level security;
alter table predeterminations enable row level security;
alter table agent_steps enable row level security;
