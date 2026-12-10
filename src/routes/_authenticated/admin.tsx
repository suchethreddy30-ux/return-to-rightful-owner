import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { ClaimTag } from "@/components/claim-tag";
import { PageHeading, Section, StatRow } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { resetDemo } from "@/lib/demo.functions";
import { resolveDisputeFn } from "@/lib/flow.functions";
import { dateTime, itemStatusLabel } from "@/lib/labels";
import { canOpen } from "@/lib/roles";

const disputesQuery = queryOptions({
  queryKey: ["admin-disputes"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("disputes")
      .select("id, reason, created_at, claim:claims(id, item:items!claims_found_item_id_fkey(tag_no, title))")
      .eq("status", "open")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

const approvalsQuery = queryOptions({
  queryKey: ["admin-approvals"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("claims")
      .select("id, approved_by, item:items!claims_found_item_id_fkey(tag_no, title)")
      .eq("needs_admin_approval", true)
      .is("admin_approved_by", null)
      .eq("status", "in_review")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

const custodyQuery = queryOptions({
  queryKey: ["admin-custody"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("custody_events")
      .select("id, action, created_at, item:items(tag_no, title)")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(12);
    if (error) throw error;
    return data;
  },
});

const settingsQuery = queryOptions({
  queryKey: ["demo-mode-setting"],
  queryFn: async () => {
    const { data, error } = await supabase.from("app_settings").select("demo_mode").maybeSingle();
    if (error) throw error;
    return { demoMode: data?.demo_mode ?? false };
  },
});

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — FindBack" },
      { name: "description", content: "Disputes, approvals for valuables and ID cards, and the custody log." },
      { property: "og:title", content: "Admin — FindBack" },
      { property: "og:description", content: "Disputes, approvals and the custody log." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (!canOpen("admin", context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(disputesQuery),
      context.queryClient.ensureQueryData(approvalsQuery),
      context.queryClient.ensureQueryData(custodyQuery),
      context.queryClient.ensureQueryData(settingsQuery),
    ]);
  },
  component: AdminDashboard,
  errorComponent: () => (
    <p className="text-destructive">The admin page could not be loaded.</p>
  ),
  notFoundComponent: () => <p>Page not found.</p>,
});

function actionLabel(action: string): string {
  if (action === "moved") return "Moved to another desk";
  return action in itemStatusLabel
    ? itemStatusLabel[action as keyof typeof itemStatusLabel]
    : action;
}

function AdminDashboard() {
  const { me } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: disputes } = useSuspenseQuery(disputesQuery);
  const { data: approvals } = useSuspenseQuery(approvalsQuery);
  const { data: custody } = useSuspenseQuery(custodyQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);

  const reset = useServerFn(resetDemo);
  const resetMutation = useMutation({
    mutationFn: () => reset(),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries();
      toast.success("Demo data is back to its starting state.");
    },
    onError: () => toast.error("Demo data could not be reset."),
  });

  const resolve = useServerFn(resolveDisputeFn);
  const resolveMutation = useMutation({
    mutationFn: (input: { disputeId: string; outcome: "reopen" | "uphold" }) => resolve({ data: input }),
    onSuccess: async (result, input) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries();
      toast.success(
        input.outcome === "reopen"
          ? "Claim reopened. It is back with the desk for review."
          : "Decision kept. The item stays at the desk.",
      );
    },
    onError: () => toast.error("The dispute could not be resolved."),
  });

  const demoModeMutation = useMutation({
    mutationFn: async (next: boolean) => {
      const { data, error } = await supabase
        .from("app_settings")
        .update({ demo_mode: next, updated_at: new Date().toISOString() })
        .eq("id", true)
        .select("demo_mode");
      if (error) throw error;
      if (data.length === 0) throw new Error("not allowed");
      return next;
    },
    onSuccess: async (next) => {
      await queryClient.invalidateQueries({ queryKey: ["demo-mode-setting"] });
      await queryClient.invalidateQueries({ queryKey: ["demo-mode"] });
      toast.success(next ? "Demo mode is on." : "Demo mode is off.");
    },
    onError: () => toast.error("Demo mode could not be changed."),
  });

  return (
    <>
      <PageHeading
        eyebrow="Admin"
        title="Disputes and approvals"
        intro="The things only the desk lead can decide."
      />
      <StatRow
        stats={[
          { label: "Open disputes", value: disputes.length },
          { label: "Awaiting your approval", value: approvals.length },
        ]}
      />

      <Section title="Open disputes" count={disputes.length} empty="No disputes are open.">
        {disputes.map((dispute) => (
          <ClaimTag
            key={dispute.id}
            tagNo={dispute.claim?.item?.tag_no ?? "Dispute"}
            kind="claim"
            title={dispute.claim?.item?.title ?? "Found item"}
            note={dispute.reason}
            stamp="In dispute"
            tone="clay"
            action={
              <>
                <Button
                  size="sm"
                  disabled={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate({ disputeId: dispute.id, outcome: "reopen" })}
                >
                  Reopen claim
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate({ disputeId: dispute.id, outcome: "uphold" })}
                >
                  Keep decision
                </Button>
              </>
            }
          />
        ))}
      </Section>

      <Section
        title="Valuables and ID cards awaiting approval"
        count={approvals.length}
        empty="Nothing is waiting for your sign-off."
      >
        {approvals.map((claim) => (
          <ClaimTag
            key={claim.id}
            tagNo={claim.item?.tag_no ?? "Claim"}
            kind="claim"
            title={claim.item?.title ?? "Found item"}
            note={
              claim.approved_by
                ? "The mediator has approved. Your sign-off is still needed."
                : "Waiting for the mediator first."
            }
            stamp="Needs admin approval"
            tone="mustard"
            action={
              <Button asChild size="sm" variant="outline">
                <Link to="/claims/$claimId" params={{ claimId: claim.id }}>
                  Review and sign off
                </Link>
              </Button>
            }
          />
        ))}
      </Section>

      <section className="mt-10">
        <div className="border-b border-border pb-2">
          <h2 className="text-xl">Custody log</h2>
        </div>
        {custody.length === 0 ? (
          <p className="mt-4 text-muted-foreground">No custody changes yet.</p>
        ) : (
          <ol className="divide-y divide-border border-b border-border">
            {custody.map((event) => (
              <li
                key={event.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_auto]"
              >
                <span className="font-mono">{event.item?.tag_no ?? "—"}</span>
                <span className="col-span-2 row-start-2 min-w-0 truncate text-muted-foreground sm:col-span-1 sm:row-start-auto">
                  {event.item?.title ?? "Item"} · {actionLabel(event.action)}
                </span>
                <time className="text-muted-foreground" dateTime={event.created_at}>
                  {dateTime(event.created_at)}
                </time>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          Latest 12 entries. The log is written automatically and can't be edited.
        </p>
      </section>

      <section className="mt-10 max-w-xl border border-border bg-card p-5">
        <h2 className="text-xl">Demo mode</h2>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <div>
            <Label htmlFor="demo-mode">Show "Try as" buttons on the sign-in page</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {me.isDemo
                ? "Only a real admin account can switch demo mode on or off."
                : "When off, nobody can open a demo account."}
            </p>
          </div>
          <Switch
            id="demo-mode"
            checked={settings.demoMode}
            disabled={me.isDemo || demoModeMutation.isPending}
            onCheckedChange={(next) => demoModeMutation.mutate(next)}
          />
        </div>
        <div className="mt-5 border-t border-dashed border-border pt-4">
          <Button
            variant="outline"
            disabled={resetMutation.isPending}
            onClick={() => resetMutation.mutate()}
          >
            {resetMutation.isPending ? "Resetting…" : "Reset demo data"}
          </Button>
          <p className="mt-2 text-sm text-muted-foreground">
            Puts the made-up items back to how they started. Real data is never touched.
          </p>
        </div>
      </section>
    </>
  );
}
