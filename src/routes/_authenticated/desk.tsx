import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { ClaimTag } from "@/components/claim-tag";
import { PageHeading, Section, StatRow } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { receiveItemFn } from "@/lib/flow.functions";
import {
  categoryLabel,
  claimStatusLabel,
  claimStatusTone,
  itemStatusLabel,
  itemStatusTone,
  shortDate,
} from "@/lib/labels";
import { canOpen } from "@/lib/roles";

const deskItemsQuery = queryOptions({
  queryKey: ["desk-items"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("items")
      .select(
        "id, tag_no, category, title, happened_on, status, high_value, desk_id, area:locations!items_area_id_fkey(name)",
      )
      .eq("kind", "found")
      .neq("status", "closed")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

const deskClaimsQuery = queryOptions({
  queryKey: ["desk-claims"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("claims")
      .select(
        "id, status, needs_admin_approval, admin_approved_by, item:items!claims_found_item_id_fkey(tag_no, title)",
      )
      .in("status", ["in_review", "ready_for_pickup"])
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/desk")({
  head: () => ({
    meta: [
      { title: "Desk — FindBack" },
      { name: "description", content: "Items to receive, items in custody, claims and pickups." },
      { property: "og:title", content: "Desk — FindBack" },
      { property: "og:description", content: "Items to receive, items in custody, claims and pickups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: ({ context }) => {
    if (!canOpen("desk", context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(deskItemsQuery),
      context.queryClient.ensureQueryData(deskClaimsQuery),
    ]);
  },
  component: DeskDashboard,
  errorComponent: () => (
    <p className="text-destructive">The desk could not be loaded.</p>
  ),
  notFoundComponent: () => <p>Page not found.</p>,
});

function DeskDashboard() {
  const { data: items } = useSuspenseQuery(deskItemsQuery);
  const { data: claims } = useSuspenseQuery(deskClaimsQuery);
  const queryClient = useQueryClient();
  const receive = useServerFn(receiveItemFn);
  const receiveMutation = useMutation({
    mutationFn: (itemId: string) => receive({ data: { itemId } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["desk-items"] });
      toast.success(
        result.matches > 0
          ? "Received. A lost report looks like a match; its owner has been told."
          : "Received and logged. No matching lost report yet.",
      );
    },
    onError: () => toast.error("The item could not be received."),
  });

  const toReceive = items.filter((item) => item.status === "reported");
  const inCustody = items.filter((item) => item.desk_id !== null);
  const toReview = claims.filter((claim) => claim.status === "in_review");
  const pickups = claims.filter((claim) => claim.status === "ready_for_pickup");

  const itemLines = (item: (typeof items)[number]) => [
    { label: "Type", value: categoryLabel[item.category] },
    { label: "Where", value: item.area?.name ?? "Not given" },
    { label: "When", value: shortDate(item.happened_on) },
  ];

  return (
    <>
      <PageHeading
        eyebrow="Help desk"
        title="Today at the desk"
        intro="What's coming in, what you're holding, and who is waiting."
      />
      <StatRow
        stats={[
          { label: "To receive", value: toReceive.length },
          { label: "In custody", value: inCustody.length },
          { label: "Claims to review", value: toReview.length },
          { label: "Pickups due", value: pickups.length },
        ]}
      />

      <Section title="To receive" count={toReceive.length} empty="Nothing is on its way to the desk.">
        {toReceive.map((item) => (
          <ClaimTag
            key={item.id}
            tagNo={item.tag_no}
            kind="found"
            title={item.title}
            lines={itemLines(item)}
            note="Reported by a finder. Not handed in yet."
            stamp="Expected"
            tone="ink"
            action={
              <Button
                size="sm"
                disabled={receiveMutation.isPending}
                onClick={() => receiveMutation.mutate(item.id)}
              >
                {receiveMutation.isPending && receiveMutation.variables === item.id
                  ? "Receiving…"
                  : "Receive at desk"}
              </Button>
            }
          />
        ))}
      </Section>

      <Section title="Claims to review" count={toReview.length} empty="No claims are waiting for you.">
        {toReview.map((claim) => (
          <ClaimTag
            key={claim.id}
            tagNo={claim.item?.tag_no ?? "Claim"}
            kind="claim"
            title={claim.item?.title ?? "Found item"}
            note={
              claim.needs_admin_approval && !claim.admin_approved_by
                ? "ID card or valuable. Needs the desk lead's approval as well."
                : "Answers are in. Check them against the item."
            }
            stamp={claimStatusLabel[claim.status]}
            tone={claimStatusTone[claim.status]}
            action={
              <Button asChild size="sm" variant="outline">
                <Link to="/claims/$claimId" params={{ claimId: claim.id }}>
                  Review answers
                </Link>
              </Button>
            }
          />
        ))}
      </Section>

      <Section title="Pickups due" count={pickups.length} empty="Nobody is due to collect anything.">
        {pickups.map((claim) => (
          <ClaimTag
            key={claim.id}
            tagNo={claim.item?.tag_no ?? "Claim"}
            kind="claim"
            title={claim.item?.title ?? "Found item"}
            note="Ask for the one-time code before handing over."
            stamp={claimStatusLabel[claim.status]}
            tone={claimStatusTone[claim.status]}
            action={
              <Button asChild size="sm" variant="outline">
                <Link to="/claims/$claimId" params={{ claimId: claim.id }}>
                  Hand over
                </Link>
              </Button>
            }
          />
        ))}
      </Section>

      <Section title="In custody" count={inCustody.length} empty="The shelves are empty.">
        {inCustody.map((item) => (
          <ClaimTag
            key={item.id}
            tagNo={item.tag_no}
            kind="found"
            title={item.title}
            lines={itemLines(item)}
            {...(item.high_value ? { note: "ID card or valuable. Keep in the locked drawer." } : {})}
            stamp={itemStatusLabel[item.status]}
            tone={itemStatusTone[item.status]}
          />
        ))}
      </Section>
    </>
  );
}
