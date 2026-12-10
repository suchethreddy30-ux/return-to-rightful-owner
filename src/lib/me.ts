import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/roles";

export interface Me {
  userId: string;
  displayName: string;
  campus: string | null;
  isDemo: boolean;
  roles: AppRole[];
  hasFacePhoto: boolean;
}

/** The signed-in person's profile, roles and photo status, read under their own access rules. */
export const meQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: ["me", userId],
    queryFn: async (): Promise<Me> => {
      const [profile, roles, priv] = await Promise.all([
        supabase.from("profiles").select("display_name, campus, is_demo").eq("id", userId).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", userId),
        supabase.from("profile_private").select("face_photo_path").eq("user_id", userId).maybeSingle(),
      ]);
      if (profile.error) throw profile.error;
      if (roles.error) throw roles.error;
      if (priv.error) throw priv.error;
      return {
        userId,
        displayName: profile.data?.display_name ?? "Member",
        campus: profile.data?.campus ?? null,
        isDemo: profile.data?.is_demo ?? false,
        roles: (roles.data ?? []).map((row) => row.role),
        hasFacePhoto: Boolean(priv.data?.face_photo_path),
      };
    },
  });
