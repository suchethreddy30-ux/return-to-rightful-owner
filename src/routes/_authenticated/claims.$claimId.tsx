import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { StatusStamp } from "@/components/claim-tag";
import { PageHeading } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  getClaimDetailFn,
  handOverFn,
  raiseDisputeFn,
  reviewClaimFn,
  showPickupCodeFn,
  submitAnswersFn,
} from "@/lib/flow.functions";
import type { ClaimDetail } from "@/lib/flow.server";
import { claimStatusLabel, claimStatusTone, dateTime } from "@/lib/labels";

const claimQuery = (claimId: string) =>
  queryOptions({
    queryKey: ["claim", claimId],
    queryFn: async () => {
      const claim = await getClaimDetailFn({ data: { claimId } });
      if (!claim) throw notFound();
      return claim;
    },
  });

export const Route = createFileRoute("/_authenticated/claims/$claimId")({
  head: () => ({
    meta: [
      { title: "Claim — FindBack" },
      { name: "description", content: "Ownership questions, the desk's decision and pickup." },
      { property: "og:title", content: "Claim — FindBack" },
      { property: "og:description", content: "Ownership questions, the desk's decision and pickup." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.claimId)) throw notFound();
    await context.queryClient.ensureQueryData(claimQuery(params.claimId));
  },
  component: ClaimPage,
  errorComponent: () => <p className="text-destructive">This claim could not be loaded.</p>,
  notFoundComponent: () => (
    <p>
      This claim doesn't exist or isn't yours.{" "}
      <Link to="/dashboard" className="text-primary underline">
        Back to my items
      </Link>
    </p>
  ),
});

function ClaimPage() {
  const { claimId } = Route.useParams();
  const { data: claim } = useSuspenseQuery(claimQuery(claimId));
  const facts = claim.facts;

  return (
    <>
      <PageHeading
        eyebrow={claim.viewer === "staff" ? "Claim review" : "Your claim"}
        title={claim.staff ? `${claim.staff.found.tagNo} · ${claim.staff.found.title}` : (claim.own?.title ?? "A found item")}
        {...(claim.viewer === "claimant" && claim.own ? { intro: `Your lost report ${claim.own.tagNo}.` } : {})}
      />
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <StatusStamp tone={claimStatusTone[claim.status]}>{claimStatusLabel[claim.status]}</StatusStamp>
        {facts ? (
          <span>
            Held item: {[facts.category, facts.colour, facts.area, facts.date].filter(Boolean).join(" · ")}
          </span>
        ) : null}
      </div>
      {claim.viewer === "staff" ? <StaffView claim={claim} /> : <ClaimantView claim={claim} />}
    </>
  );
}

function useRefresh(claimId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries().then(() => queryClient.invalidateQueries({ queryKey: ["claim", claimId] }));
}

// ------------------------------------------------------------------ claimant

function ClaimantView({ claim }: { claim: ClaimDetail }) {
  const refresh = useRefresh(claim.id);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);

  const submit = useServerFn(submitAnswersFn);
  const answerMutation = useMutation({
    mutationFn: () =>
      submit({
        data: {
          claimId: claim.id,
          answers: claim.questions.map((q) => ({ id: q.id, answer: answers[q.id] ?? "" })),
        },
      }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refresh();
      toast.success("Answers sent to the desk.");
    },
    onError: () => toast.error("Please answer every question (up to 500 characters each)."),
  });

  const showCode = useServerFn(showPickupCodeFn);
  const codeMutation = useMutation({
    mutationFn: () => showCode({ data: { claimId: claim.id } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCode({ code: result.code, expiresAt: result.expiresAt });
    },
    onError: () => toast.error("A pickup code could not be made."),
  });

  const dispute = useServerFn(raiseDisputeFn);
  const disputeMutation = useMutation({
    mutationFn: () => dispute({ data: { claimId: claim.id, reason } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refresh();
      toast.success("Sent to the desk lead.");
    },
    onError: () => toast.error("Please explain in a sentence or two (at least 10 characters)."),
  });

  if (claim.status === "awaiting_answers") {
    const allFilled = claim.questions.every((q) => (answers[q.id] ?? "").trim() !== "");
    return (
      <form
        className="mt-8 max-w-xl space-y-5"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          answerMutation.mutate();
        }}
      >
        <p className="text-muted-foreground">
          Only the owner would know these. Desk staff compare your answers with the item before anything is
          handed over.
        </p>
        {claim.questions.map((q, index) => (
          <div key={q.id}>
            <Label htmlFor={`answer-${q.id}`}>
              <span className="mr-2 font-mono text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              {q.question}
            </Label>
            <Textarea
              id={`answer-${q.id}`}
              rows={2}
              maxLength={500}
              className="mt-1"
              value={answers[q.id] ?? ""}
              onChange={(event) => setAnswers((prev) => ({ ...prev, [q.id]: event.target.value }))}
            />
          </div>
        ))}
        <Button type="submit" disabled={!allFilled || answerMutation.isPending}>
          {answerMutation.isPending ? "Sending…" : "Send answers"}
        </Button>
      </form>
    );
  }

  return (
    <div className="mt-8 max-w-xl space-y-6">
      {claim.status === "in_review" ? (
        <p>
          The desk is checking your answers.
          {claim.needsAdminApproval ? " ID cards and valuables also need the desk lead's approval." : ""}
        </p>
      ) : null}

      {claim.status === "ready_for_pickup" ? (
        <div className="border border-border bg-card p-5">
          <h2 className="text-xl">Collect it at the help desk</h2>
          {code ? (
            <>
              <p className="mt-4 font-mono text-4xl tracking-[0.3em]" aria-label="Pickup code">
                {code.code}
              </p>
              <p className="mt-3 text-sm text-muted-foreground">
                Show this to desk staff. It works once, until {dateTime(code.expiresAt)}. It won't be shown
                again; opening a new code cancels this one.
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-muted-foreground">
                Open your one-time code when you're at the desk. Each new code cancels the one before.
              </p>
              <Button className="mt-4" disabled={codeMutation.isPending} onClick={() => codeMutation.mutate()}>
                {codeMutation.isPending ? "Opening…" : "Show my pickup code"}
              </Button>
            </>
          )}
        </div>
      ) : null}

      {claim.status === "rejected" ? (
        <form
          className="space-y-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            disputeMutation.mutate();
          }}
        >
          <p>The desk did not approve this claim. If you think that's wrong, the desk lead can look again.</p>
          <Label htmlFor="reason">Why should it be looked at again?</Label>
          <Textarea id="reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button type="submit" variant="outline" disabled={reason.trim().length < 10 || disputeMutation.isPending}>
            {disputeMutation.isPending ? "Sending…" : "Ask the desk lead to look again"}
          </Button>
        </form>
      ) : null}

      {claim.status === "disputed" ? <p>The desk lead is looking at this again. You'll see the result here.</p> : null}
      {claim.status === "collected" ? <p>Collected. This claim is closed.</p> : null}

      <AnswerList questions={claim.questions} title="Your answers" />
    </div>
  );
}

function AnswerList({ questions, title }: { questions: ClaimDetail["questions"]; title: string }) {
  if (questions.length === 0) return null;
  return (
    <section>
      <h2 className="border-b border-border pb-2 text-xl">{title}</h2>
      <dl className="divide-y divide-border">
        {questions.map((q) => (
          <div key={q.id} className="py-3">
            <dt className="text-sm text-muted-foreground">{q.question}</dt>
            <dd className="mt-1">{q.answer || "Not answered yet"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ------------------------------------------------------------------ desk staff

const verdictText: Record<string, string> = {
  fits: "The answers agree with what the desk recorded.",
  partly: "Some answers agree; others are vague or missing.",
  does_not_fit: "The answers do not agree with what the desk recorded.",
};

type StaffSide = NonNullable<ClaimDetail["staff"]>["found"];

function SidePanel({ title, side }: { title: string; side: StaffSide }) {
  return (
    <section className="border border-border bg-card p-4">
      <h2 className="text-lg">{title}</h2>
      <p className="mt-1 font-mono text-sm text-muted-foreground">
        {side.tagNo} · {side.title}
      </p>
      {side.photoUrl ? (
        <img
          src={side.photoUrl}
          alt={`Photo for ${side.tagNo}`}
          width={480}
          height={320}
          loading="lazy"
          className="mt-3 aspect-[3/2] w-full border border-border object-cover"
        />
      ) : null}
      {side.details.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No private details were recorded.</p>
      ) : (
        <dl className="mt-3 space-y-2 text-sm">
          {side.details.map((row) => (
            <div key={row.label}>
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function StaffView({ claim }: { claim: ClaimDetail }) {
  const staff = claim.staff;
  const refresh = useRefresh(claim.id);
  const [code, setCode] = useState("");

  const review = useServerFn(reviewClaimFn);
  const reviewMutation = useMutation({
    mutationFn: (decision: "approve" | "reject") => review({ data: { claimId: claim.id, decision } }),
    onSuccess: async (result, decision) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refresh();
      toast.success(
        decision === "reject"
          ? "Claim turned down. The item stays at the desk."
          : result.released
            ? "Approved. The owner can now open a pickup code."
            : "Approval recorded. One more sign-off is needed.",
      );
    },
    onError: () => toast.error("The decision could not be saved."),
  });

  const hand = useServerFn(handOverFn);
  const handMutation = useMutation({
    mutationFn: () => hand({ data: { claimId: claim.id, code } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await refresh();
      toast.success("Handed over and logged.");
    },
    onError: () => toast.error("The handover could not be saved."),
  });

  if (!staff) return null;
  const waitingOn =
    claim.needsAdminApproval && !staff.adminApproved
      ? staff.mediatorApproved
        ? "The mediator has approved. The desk lead's sign-off is still needed."
        : "ID card or valuable: needs a mediator and the desk lead, two different people."
      : !staff.mediatorApproved && staff.adminApproved
        ? "The desk lead has signed off. A mediator still has to approve."
        : null;

  return (
    <div className="mt-8 space-y-8">
      <p className="text-sm text-muted-foreground">Claimed by {staff.claimantName}.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <SidePanel title="What the desk holds" side={staff.found} />
        {staff.lost ? <SidePanel title="What the claimant reported lost" side={staff.lost} /> : null}
      </div>

      <div className="max-w-2xl">
        <AnswerList questions={claim.questions} title="Ownership answers" />
      </div>

      <section className="max-w-2xl border-l-2 border-accent pl-4 text-sm">
        <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
          Suggestions only. A person decides
        </h2>
        {staff.score !== null ? (
          <p className="mt-2">
            Match score {Math.round(staff.score * 100)} out of 100
            {staff.reasons.length > 0 ? `: ${staff.reasons.join(", ").toLowerCase()}.` : "."}
          </p>
        ) : (
          <p className="mt-2">This claim did not come from a suggested match.</p>
        )}
        {staff.verdict ? (
          <p className="mt-1">Automatic answer check: {verdictText[staff.verdict] ?? "No result."}</p>
        ) : claim.status === "in_review" ? (
          <p className="mt-1">No automatic answer check is available. Compare the answers yourself.</p>
        ) : null}
      </section>

      {claim.status === "awaiting_answers" ? <p>Waiting for the claimant to answer.</p> : null}

      {claim.status === "in_review" ? (
        <section className="max-w-2xl">
          {waitingOn ? <p className="mb-3">{waitingOn}</p> : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate("approve")}>
              {claim.needsAdminApproval && staff.viewerIsAdmin && !staff.adminApproved
                ? "Give desk lead sign-off"
                : "Approve claim"}
            </Button>
            <Button
              variant="outline"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate("reject")}
            >
              Turn down
            </Button>
          </div>
        </section>
      ) : null}

      {claim.status === "ready_for_pickup" ? (
        <form
          className="max-w-sm space-y-3 border border-border bg-card p-5"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            handMutation.mutate();
          }}
        >
          <h2 className="text-xl">Hand over</h2>
          <Label htmlFor="pickup-code">One-time code from the owner</Label>
          <Input
            id="pickup-code"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            className="font-mono text-lg tracking-[0.3em]"
          />
          <Button type="submit" disabled={code.length !== 6 || handMutation.isPending}>
            {handMutation.isPending ? "Checking…" : "Check code and hand over"}
          </Button>
        </form>
      ) : null}

      {claim.status === "collected" ? <p>Handed over. This claim is closed.</p> : null}
      {claim.status === "rejected" ? <p>This claim was turned down.</p> : null}
      {claim.status === "disputed" ? <p>The desk lead is reviewing a dispute on this claim.</p> : null}
    </div>
  );
}
