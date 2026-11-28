import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabaseAdmin()
    .from("plans")
    .select("id, payer_name, plan_name")
    .order("payer_name");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ plans: data });
}
