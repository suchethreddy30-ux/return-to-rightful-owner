import { createClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { DEMO_ACCOUNT_ROLES, DEMO_ROLES, homeFor, type DemoRole } from "@/lib/roles";

// Fixed addresses of the three seeded demo accounts. Nothing else can be signed in this way.
const demoEmail = (role: DemoRole) => `demo-${role}@findback-demo.app`;

function publicClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Backend is not configured");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export async function readDemoMode(): Promise<boolean> {
  const { data, error } = await publicClient().from("app_settings").select("demo_mode").maybeSingle();
  if (error) {
    console.error("[demo] could not read demo mode", error.message);
    return false;
  }
  return data?.demo_mode ?? false;
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) return null;
  return data.users.find((user) => user.email === email)?.id ?? null;
}

/** Creates any missing demo account and marks it as demo. Returns true when something was created. */
async function ensureDemoAccounts(): Promise<boolean> {
  const { data: existing, error } = await supabaseAdmin
    .from("profiles")
    .select("demo_key")
    .in("demo_key", [...DEMO_ROLES]);
  if (error) throw new Error("Could not check demo accounts");
  const have = new Set((existing ?? []).map((row) => row.demo_key));
  let created = false;

  for (const role of DEMO_ROLES) {
    if (have.has(role)) continue;
    const email = demoEmail(role);
    const { data: made, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    const userId = made?.user?.id ?? (createError ? await findUserIdByEmail(email) : null);
    if (!userId) {
      console.error("[demo] could not create demo account", createError?.message);
      throw new Error("Could not set up demo accounts");
    }
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .upsert({ id: userId, is_demo: true, demo_key: role, display_name: `Demo ${role}` });
    if (profileError) throw new Error("Could not set up demo accounts");
    const { error: roleError } = await supabaseAdmin
      .from("user_roles")
      .upsert(
        DEMO_ACCOUNT_ROLES[role].map((r) => ({ user_id: userId, role: r })),
        { onConflict: "user_id,role", ignoreDuplicates: true },
      );
    if (roleError) throw new Error("Could not set up demo accounts");
    created = true;
  }
  return created;
}

export async function resetDemoData(): Promise<void> {
  await ensureDemoAccounts();
  const { error } = await supabaseAdmin.rpc("reset_demo_data");
  if (error) {
    console.error("[demo] reset failed", error.message);
    throw new Error("Could not reset demo data");
  }
}

export type DemoSessionResult =
  | { ok: true; accessToken: string; refreshToken: string; home: "/dashboard" | "/desk" | "/admin" }
  | { ok: false; error: string };

/** Issues a session for one seeded demo account. Refused when demo mode is off. */
export async function createDemoSession(role: DemoRole): Promise<DemoSessionResult> {
  if (!(await readDemoMode())) return { ok: false, error: "Demo mode is switched off." };
  try {
    if (await ensureDemoAccounts()) await resetDemoData();
    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: demoEmail(role),
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) throw new Error(linkError?.message ?? "no token");
    const { data, error } = await publicClient().auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    if (error || !data.session) throw new Error(error?.message ?? "no session");
    return {
      ok: true,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      home: homeFor(DEMO_ACCOUNT_ROLES[role]),
    };
  } catch (error) {
    console.error("[demo] sign-in failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "The demo could not be opened. Try again in a moment." };
  }
}
