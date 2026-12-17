import { db } from "@/lib/db";

// Called daily by Vercel Cron (vercel.json) and every 6 hours by GitHub Actions so the free Supabase project stays active.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  await db.keepAlive.upsert({
    where: { id: 1 },
    update: { pingedAt: now },
    create: { id: 1, pingedAt: now },
  });
  await db.student.count();

  // Read a real non-empty row through Supabase's Data API so gateway + Postgres both record table activity.
  // KeepAlive holds only id=1 and pingedAt; all learner tables remain RLS-locked with zero public policies.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return Response.json({ error: "Supabase configuration missing" }, { status: 500 });
  }

  const headers = { apikey: supabaseKey };
  const api = await fetch(`${supabaseUrl}/rest/v1/KeepAlive?select=id,pingedAt&id=eq.1`, {
    headers,
    cache: "no-store",
  });
  if (!api.ok) {
    return Response.json({ error: `Supabase Data API returned ${api.status}` }, { status: 502 });
  }
  const rows = (await api.json()) as Array<{ id: number; pingedAt: string }>;
  if (rows.length === 0) {
    return Response.json({ error: "Supabase Data API returned 0 KeepAlive rows" }, { status: 502 });
  }

  // Also touch GoTrue health (non-fatal) so Auth sees periodic traffic alongside Postgres and PostgREST.
  await fetch(`${supabaseUrl}/auth/v1/health`, {
    headers,
    cache: "no-store",
  }).catch(() => null);

  return Response.json({ ok: true, at: now.toISOString(), pingedAt: rows[0].pingedAt });
}
