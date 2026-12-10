import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { ClaimTag } from "@/components/claim-tag";
import { PageHeading, Section, StatRow } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { startClaimFn } from "@/lib/flow.functions";
import {
  categoryLabel,
  claimStatusLabel,
  claimStatusTone,
  itemStatusLabel,
  itemStatusTone,
  shortDate,
} from "@/lib/labels";

const myItemsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-items", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select(
          "id, tag_no, kind, category, title, colour, happened_on, status, area:locations!items_area_id_fkey(name)",
        )
        .eq("reporter_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

const myClaimsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-claims", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("claims")
        .select("id, status, match_id, match:matches(lost_item_id), answers:claim_answers(id, answer)")
        .eq("claimant_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

// Suggested matches for things this person lost. Only their own lost report is shown;
// nothing about the handed-in item leaves the desk before ownership is checked.
const myMatchesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-matches", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select("id, lost_item_id, created_at")
        .eq("status", "suggested")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "My items — FindBack" },
      { name: "description", content: "Your lost and found reports, and what happens next." },
      { property: "og:title", content: "My items — FindBack" },
      { property: "og:description", content: "Your lost and found reports, and what happens next." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(myItemsQuery(context.me.userId)),
      context.queryClient.ensureQueryData(myClaimsQuery(context.me.userId)),
      context.queryClient.ensureQueryData(myMatchesQuery(context.me.userId)),
    ]);
  },
  component: UserDashboard,
  errorComponent: () => (
    <p className="text-destructive">Your items could not be loaded.</p>
  ),
  notFoundComponent: () => <p>Page not found.</p>,
});

function UserDashboard() {
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: items } = useSuspenseQuery(myItemsQuery(me.userId));
  const { data: claims } = useSuspenseQuery(myClaimsQuery(me.userId));
  const { data: matches } = useSuspenseQuery(myMatchesQuery(me.userId));

  const lost = items.filter((item) => item.kind === "lost");
  const found = items.filter((item) => item.kind === "found");
  const itemById = new Map(items.map((item) => [item.id, item]));
  const needAnswers = claims.filter((claim) => claim.status === "awaiting_answers");
  const ready = claims.filter((claim) => claim.status === "ready_for_pickup");
  const actionable = [...ready, ...needAnswers];
  const inProgress = claims.filter((claim) => ["in_review", "rejected", "disputed"].includes(claim.status));

  const claimedMatchIds = new Set(claims.map((claim) => claim.match_id));
  const possible = matches.filter((match) => {
    const mine = itemById.get(match.lost_item_id);
    return mine?.kind === "lost" && mine.status === "matched" && !claimedMatchIds.has(match.id);
  });

  const startClaim = useServerFn(startClaimFn);
  const claimMutation = useMutation({
    mutationFn: (matchId: string) => startClaim({ data: { matchId } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries();
      void navigate({ to: "/claims/$claimId", params: { claimId: result.claimId } });
    },
    onError: () => toast.error("The claim could not be started."),
  });

  return (
    <>
      <PageHeading
        eyebrow="My items"
        title={`Hello, ${me.displayName}`}
        intro="Everything you've reported, and anything that needs you."
      />
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button asChild>
          <Link to="/report" search={{ kind: "lost" }}>
            Report something lost
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/report" search={{ kind: "found" }}>
            Report something found
          </Link>
        </Button>
      </div>
      <StatRow
        stats={[
          { label: "Lost reports", value: lost.length },
          { label: "Found reports", value: found.length },
          { label: "Waiting for your answers", value: needAnswers.length },
          { label: "Ready for pickup", value: ready.length },
        ]}
      />

      <Section
        title="Needs you"
        count={actionable.length + possible.length}
        empty="Nothing needs you right now."
      >
        {possible.map((match) => {
          const mine = itemById.get(match.lost_item_id);
          return (
            <ClaimTag
              key={match.id}
              tagNo={mine?.tag_no ?? "Match"}
              kind="lost"
              title={mine?.title ?? "Your lost item"}
              note="Something handed in at the desk looks similar. Answer a few questions to check if it's yours."
              stamp="Possible match"
              tone="mustard"
              action={
                <Button
                  size="sm"
                  disabled={claimMutation.isPending}
                  onClick={() => claimMutation.mutate(match.id)}
                >
                  {claimMutation.isPending && claimMutation.variables === match.id
                    ? "Preparing questions…"
                    : "This could be mine"}
                </Button>
              }
            />
          );
        })}
        {actionable.map((claim) => {
          const lostItem = claim.match ? itemById.get(claim.match.lost_item_id) : undefined;
          const open = claim.answers.filter((a) => !a.answer).length;
          const isReady = claim.status === "ready_for_pickup";
          return (
            <ClaimTag
              key={claim.id}
              tagNo={lostItem?.tag_no ?? "Claim"}
              kind="claim"
              title={lostItem?.title ?? "A found item"}
              note={
                isReady
                  ? "Bring your one-time code to the help desk."
                  : `${open} ownership ${open === 1 ? "question" : "questions"} to answer.`
              }
              stamp={claimStatusLabel[claim.status]}
              tone={claimStatusTone[claim.status]}
              action={
                <Button asChild size="sm" variant={isReady ? "accent" : "default"}>
                  <Link to="/claims/$claimId" params={{ claimId: claim.id }}>
                    {isReady ? "Show pickup code" : "Answer questions"}
                  </Link>
                </Button>
              }
            />
          );
        })}
      </Section>

      {inProgress.length > 0 ? (
        <Section title="Claims in progress" count={inProgress.length} empty="">
          {inProgress.map((claim) => {
            const lostItem = claim.match ? itemById.get(claim.match.lost_item_id) : undefined;
            return (
              <ClaimTag
                key={claim.id}
                tagNo={lostItem?.tag_no ?? "Claim"}
                kind="claim"
                title={lostItem?.title ?? "A found item"}
                note={
                  claim.status === "in_review"
                    ? "The desk is checking your answers."
                    : claim.status === "rejected"
                      ? "The desk did not approve this claim."
                      : "The desk lead is looking at this again."
                }
                stamp={claimStatusLabel[claim.status]}
                tone={claimStatusTone[claim.status]}
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link to="/claims/$claimId" params={{ claimId: claim.id }}>
                      Open
                    </Link>
                  </Button>
                }
              />
            );
          })}
        </Section>
      ) : null}

      <Section title="Things I lost" count={lost.length} empty="You haven't reported anything lost.">
        {lost.map((item) => (
          <ItemTag key={item.id} item={item} />
        ))}
      </Section>

      <Section title="Things I found" count={found.length} empty="You haven't reported anything found.">
        {found.map((item) => (
          <ItemTag key={item.id} item={item} />
        ))}
      </Section>
    </>
  );
}

type Item = Awaited<ReturnType<NonNullable<ReturnType<typeof myItemsQuery>["queryFn"]>>>[number];

function ItemTag({ item }: { item: Item }) {
  return (
    <ClaimTag
      tagNo={item.tag_no}
      kind={item.kind}
      title={item.title}
      lines={[
        { label: "Type", value: categoryLabel[item.category] },
        { label: "Where", value: item.area?.name ?? "Not given" },
        { label: "When", value: shortDate(item.happened_on) },
      ]}
      {...(item.kind === "found" && item.status === "reported"
        ? { note: "Please hand this in at the help desk." }
        : {})}
      stamp={itemStatusLabel[item.status]}
      tone={itemStatusTone[item.status]}
    />
  );
}
