import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEMO_ROLES } from "@/lib/roles";

import { createDemoSession, readDemoMode, resetDemoData } from "./demo.server";

export const getDemoMode = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: await readDemoMode(),
}));

// Public on purpose: it can only ever sign in one of the three seeded demo accounts,
// and only while demo mode is on.
export const demoSignIn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ role: z.enum(DEMO_ROLES) }).parse(d))
  .handler(async ({ data }) => createDemoSession(data.role));

export const resetDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error || !isAdmin) return { ok: false as const, error: "Only an admin can reset demo data." };
    await resetDemoData();
    return { ok: true as const };
  });
