import "server-only";
import { createClient } from "@supabase/supabase-js";

// Service-role client. Server-only — never import into client components.
// RLS is on with no public policies, so all DB access flows through here.
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env vars");
  return createClient(url, key, { auth: { persistSession: false } });
}
