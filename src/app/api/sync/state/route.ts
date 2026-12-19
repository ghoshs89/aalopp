import { getFamilyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadSyncState } from "@/lib/sync-state";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  if (!(await getFamilyUser())) {
    return Response.json({ error: "Not signed in" }, { status: 401, headers: NO_STORE });
  }

  const rawSince = new URL(request.url).searchParams.get("since");
  let since: Date | undefined;
  if (rawSince) {
    const parsed = new Date(rawSince);
    if (Number.isNaN(parsed.getTime())) {
      return Response.json({ error: "Invalid since timestamp" }, { status: 400, headers: NO_STORE });
    }
    since = parsed;
  }

  const payload = await loadSyncState(db, since);
  return Response.json(payload, { headers: NO_STORE });
}
