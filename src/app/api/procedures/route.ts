import { supabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabaseAdmin()
    .from("procedures_catalog")
    .select("cdt_code, description, category, ucr_fee")
    .order("cdt_code");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ procedures: data });
}
