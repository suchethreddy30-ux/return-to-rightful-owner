import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { meQueryOptions } from "@/lib/me";
import { canOpen } from "@/lib/roles";

// The session lives in the browser, so this subtree renders client-side only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const me = await context.queryClient.ensureQueryData(meQueryOptions(data.user.id));
    // Real accounts add a face photo before anything else. Demo accounts skip it.
    if (!me.isDemo && !me.hasFacePhoto && location.pathname !== "/welcome") {
      throw redirect({ to: "/welcome" });
    }
    return { me };
  },
  component: SignedInLayout,
});

const navClass =
  "border-b-2 border-transparent px-1 py-2 text-sm text-muted-foreground hover:text-foreground";
const navActive = { className: "border-accent text-foreground font-medium" };

function SignedInLayout() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      {me.isDemo ? (
        <div className="bg-accent px-5 py-1.5 text-center text-sm text-accent-foreground">
          Demo account. Everyone and everything shown here is made up.
        </div>
      ) : null}
      <header className="border-b border-border">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 pt-4">
          <Link to="/" aria-label="FindBack home">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm text-muted-foreground sm:inline">
              {me.displayName}
            </span>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
          <nav aria-label="Sections" className="col-span-2 mt-3 flex gap-5">
            <Link to="/dashboard" className={navClass} activeProps={navActive}>
              My items
            </Link>
            {canOpen("desk", me.roles) ? (
              <Link to="/desk" className={navClass} activeProps={navActive}>
                Desk
              </Link>
            ) : null}
            {canOpen("admin", me.roles) ? (
              <Link to="/admin" className={navClass} activeProps={navActive}>
                Admin
              </Link>
            ) : null}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
