import { queryOptions, useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useHydrated, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { demoSignIn, getDemoMode } from "@/lib/demo.functions";
import { DEMO_ROLES, homeFor, type DemoRole } from "@/lib/roles";

const demoModeQuery = queryOptions({
  queryKey: ["demo-mode"],
  queryFn: () => getDemoMode(),
});

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — FindBack" },
      { name: "description", content: "Sign in to FindBack to report or collect an item." },
      { property: "og:title", content: "Sign in — FindBack" },
      { property: "og:description", content: "Sign in to FindBack to report or collect an item." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(demoModeQuery),
  component: AuthPage,
  errorComponent: () => (
    <p className="p-6 text-destructive">The sign-in page could not load.</p>
  ),
  notFoundComponent: () => <p className="p-6">Page not found.</p>,
});

const demoLabel: Record<DemoRole, string> = {
  user: "Try as User",
  mediator: "Try as Mediator",
  admin: "Try as Admin",
};

const demoHint: Record<DemoRole, string> = {
  user: "Someone who lost and found things",
  mediator: "The person behind the desk",
  admin: "The desk lead who settles disputes",
};

function AuthPage() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const { data: demo } = useSuspenseQuery(demoModeQuery);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Already signed in (or just arrived from the emailed link): go to the right dashboard.
  useEffect(() => {
    let cancelled = false;
    const goHome = async (userId: string) => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      if (!cancelled) void navigate({ to: homeFor((data ?? []).map((r) => r.role)), replace: true });
    };
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void goHome(data.session.user.id);
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const startDemo = useServerFn(demoSignIn);
  const demoMutation = useMutation({
    mutationFn: (role: DemoRole) => startDemo({ data: { role } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setDemoError(result.error);
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (error) {
        setDemoError("The demo could not be opened. Try again in a moment.");
        return;
      }
      void navigate({ to: result.home, replace: true });
    },
    onError: () => setDemoError("The demo could not be opened. Try again in a moment."),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    setFormError(null);
    setSending(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: `${window.location.origin}/auth` },
    });
    setSending(false);
    if (error) {
      setFormError("We couldn't send the email. Check the address and try again.");
      return;
    }
    setSentTo(address);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showSignIn={false} />
      <main className="mx-auto grid max-w-5xl gap-10 px-5 py-10 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:gap-16 md:py-16">
        <section>
          <h1 className="text-3xl sm:text-4xl">Sign in</h1>
          <p className="mt-3 max-w-sm text-muted-foreground">
            Enter your email and we'll send you a sign-in link. No password to remember.
          </p>

          {sentTo ? (
            <div className="mt-8 max-w-sm border border-border bg-card p-5" role="status">
              <h2 className="text-xl">Check your email</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a sign-in link to <span className="text-foreground">{sentTo}</span>. Open it
                on this device.
              </p>
              <Button variant="link" className="mt-2 h-auto p-0" onClick={() => setSentTo(null)}>
                Use a different email
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 max-w-sm space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@campus.edu"
                  className="h-11 bg-card"
                />
              </div>
              {formError ? (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
              <Button type="submit" size="lg" disabled={!hydrated || sending} className="w-full">
                {sending ? "Sending…" : "Email me a sign-in link"}
              </Button>
              <p className="text-sm text-muted-foreground">
                First time here? After the link, we'll ask for one photo of your face. The desk uses
                it to check it's you at pickup.
              </p>
            </form>
          )}
        </section>

        {demo.enabled ? (
          <section aria-labelledby="demo-heading" className="self-start border border-border bg-card p-5 md:mt-4">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
              Demo
            </p>
            <h2 id="demo-heading" className="mt-1 text-xl">
              Just looking?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Demo accounts skip the email link and the photo. Every person, place and item in them
              is made up.
            </p>
            <div className="mt-4 space-y-2">
              {DEMO_ROLES.map((role) => (
                <Button
                  key={role}
                  type="button"
                  variant="outline"
                  disabled={!hydrated || demoMutation.isPending}
                  onClick={() => {
                    setDemoError(null);
                    demoMutation.mutate(role);
                  }}
                  className="h-auto w-full justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="font-medium">{demoLabel[role]}</span>
                  <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
                    {demoHint[role]}
                  </span>
                </Button>
              ))}
            </div>
            {demoMutation.isPending ? (
              <p className="mt-3 text-sm text-muted-foreground" role="status">
                Opening the demo…
              </p>
            ) : null}
            {demoError ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {demoError}
              </p>
            ) : null}
          </section>
        ) : null}
      </main>
    </div>
  );
}
