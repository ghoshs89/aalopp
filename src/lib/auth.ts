import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAllowedEmail } from "./allowlist";
import { createSupabaseServerClient } from "./supabase/server";

/**
 * The signed-in family account, or null.
 * Accepts either an SSR session cookie (web) or a Supabase Authorization: Bearer JWT (mobile sync),
 * always re-validating with Supabase rather than trusting headers or cookies blindly.
 */
export async function getFamilyUser() {
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
    } = await supabase.auth.getUser(token);
    return user && isAllowedEmail(user.email) ? user : null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user && isAllowedEmail(user.email) ? user : null;
}

export async function requireFamilyUser() {
  const user = await getFamilyUser();
  if (!user) redirect("/login");
  return user;
}
