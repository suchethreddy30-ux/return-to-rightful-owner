// Server-side steps of the hand-back flow: report, receive, match, claim, review, pickup, disputes.
// Each step first works out who is calling with their own (access-limited) client, then writes
// with the admin client. Database triggers still guard every release and write the custody log.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { checkAnswers, rateMatches, writeOwnershipQuestions, type ReportForAi } from "@/lib/ai.server";
import { answersComplete, cleanQuestions, planApproval } from "@/lib/claim-rules";
import { categoryLabel } from "@/lib/labels";
import { combineScores, isPossibleMatch, ruleScore, shortlist } from "@/lib/matching";
import {
  checkPickupCode,
  generatePickupCode,
  hashPickupCode,
  PICKUP_CODE_HOURS,
} from "@/lib/pickup-code";
import { publicFacts, type PublicFacts } from "@/lib/privacy";
import type { AppRole } from "@/lib/roles";

type Enums = Database["public"]["Enums"];
export interface Ctx {
  supabase: SupabaseClient<Database>;
  userId: string;
}
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

interface Caller {
  id: string;
  isDemo: boolean;
  roles: AppRole[];
  isStaff: boolean;
  isAdmin: boolean;
}

async function whoIs(ctx: Ctx): Promise<Caller> {
  const [demo, roles] = await Promise.all([
    ctx.supabase.rpc("is_demo_user"),
    ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId),
  ]);
  if (demo.error || roles.error) throw new Error("Could not check your account");
  const list = (roles.data ?? []).map((row) => row.role);
  const isAdmin = list.includes("admin");
  return {
    id: ctx.userId,
    isDemo: Boolean(demo.data),
    roles: list,
    isAdmin,
    isStaff: isAdmin || list.includes("mediator"),
  };
}

const ITEM_SELECT =
  "id, tag_no, kind, category, title, colour, area_id, happened_on, status, reporter_id, " +
  "area:locations!items_area_id_fkey(name), " +
  "private:item_private(serial_number, contents, identifying_marks, exact_spot), " +
  "photos:item_photos(storage_path)";

interface PrivateDetails {
  serial_number: string | null;
  contents: string | null;
  identifying_marks: string | null;
  exact_spot: string | null;
}
interface FullItem {
  id: string;
  tag_no: string;
  kind: Enums["item_kind"];
  category: Enums["item_category"];
  title: string;
  colour: string | null;
  area_id: string | null;
  happened_on: string;
  status: Enums["item_status"];
  reporter_id: string;
  area: { name: string } | null;
  private: PrivateDetails | PrivateDetails[] | null;
  photos: { storage_path: string }[];
}

const asItem = (row: unknown) => row as FullItem;
const asItems = (rows: unknown) => (rows ?? []) as FullItem[];

function privateOf(item: FullItem): PrivateDetails | null {
  return Array.isArray(item.private) ? (item.private[0] ?? null) : item.private;
}

async function loadItem(id: string, isDemo: boolean): Promise<FullItem | null> {
  const { data } = await supabaseAdmin
    .from("items")
    .select(ITEM_SELECT)
    .eq("id", id)
    .eq("is_demo", isDemo)
    .maybeSingle();
  return data ? asItem(data) : null;
}

async function photoUrl(item: FullItem): Promise<string | null> {
  const path = item.photos[0]?.storage_path;
  if (!path) return null;
  const { data } = await supabaseAdmin.storage.from("item-photos").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

async function forAi(item: FullItem): Promise<ReportForAi> {
  const priv = privateOf(item);
  const lines = [
    `Type: ${categoryLabel[item.category]}`,
    `Description: ${item.title}`,
    `Colour: ${item.colour ?? "not given"}`,
    `Area: ${item.area?.name ?? "not given"}`,
    `Date: ${item.happened_on}`,
    priv?.identifying_marks ? `Identifying marks: ${priv.identifying_marks}` : "",
    priv?.contents ? `Contents: ${priv.contents}` : "",
    priv?.serial_number ? `Serial or card number: ${priv.serial_number}` : "",
    priv?.exact_spot ? `Exact spot: ${priv.exact_spot}` : "",
  ];
  return { text: lines.filter(Boolean).join("\n"), photoUrl: await photoUrl(item) };
}

const facts = (item: FullItem) => ({
  category: item.category,
  colour: item.colour,
  areaId: item.area_id,
  happenedOn: item.happened_on,
  title: item.title,
});

/** Looks for the other half of a report. Stores suggestions only; never a claim or a release. */
async function runMatching(target: FullItem, caller: Caller): Promise<number> {
  const wantKind = target.kind === "lost" ? "found" : "lost";
  const statuses: Enums["item_status"][] =
    wantKind === "found" ? ["deposited", "matched"] : ["reported", "matched"];
  const { data } = await supabaseAdmin
    .from("items")
    .select(ITEM_SELECT)
    .eq("is_demo", caller.isDemo)
    .eq("kind", wantKind)
    .in("status", statuses)
    .neq("reporter_id", target.reporter_id)
    .limit(200);

  const ranked = shortlist(
    asItems(data).map((item) => ({
      item,
      rule: target.kind === "lost" ? ruleScore(facts(target), facts(item)) : ruleScore(facts(item), facts(target)),
    })),
  );
  if (ranked.length === 0) return 0;

  let closer: number[] | null = null;
  if (target.kind === "lost") {
    closer = await rateMatches(await forAi(target), await Promise.all(ranked.map((c) => forAi(c.item))));
  } else {
    // One found item against several lost reports: rate each pair on its own.
    const foundReport = await forAi(target);
    const each = await Promise.all(
      ranked.map(async (c) => (await rateMatches(await forAi(c.item), [foundReport]))?.[0] ?? null),
    );
    closer = each.every((score) => score !== null) ? (each as number[]) : null;
  }

  let stored = 0;
  for (const [index, candidate] of ranked.entries()) {
    const look = closer?.[index] ?? null;
    const score = combineScores(candidate.rule.score, look);
    if (!isPossibleMatch(score)) continue;
    const lost = target.kind === "lost" ? target : candidate.item;
    const found = target.kind === "lost" ? candidate.item : target;
    // Reasons are readable by the person who lost the item, so they never quote private details.
    const reasons = [...candidate.rule.reasons];
    if (look !== null && look >= 0.7) reasons.push("Descriptions and photos agree");
    const { data: made, error } = await supabaseAdmin
      .from("matches")
      .upsert(
        { lost_item_id: lost.id, found_item_id: found.id, score, reasons, is_demo: caller.isDemo },
        { onConflict: "lost_item_id,found_item_id", ignoreDuplicates: true },
      )
      .select("id");
    if (error || !made || made.length === 0) continue;
    stored += 1;
    await supabaseAdmin
      .from("items")
      .update({ status: "matched", last_actor_id: caller.id })
      .in("id", [lost.id, found.id])
      .in("status", ["reported", "deposited"]);
  }
  return stored;
}

// ---------------------------------------------------------------- report

export interface ReportInput {
  kind: Enums["item_kind"];
  category: Enums["item_category"];
  title: string;
  colour: string | null;
  areaId: string;
  happenedOn: string;
  identifyingMarks: string | null;
  contents: string | null;
  serialNumber: string | null;
  exactSpot: string | null;
  photoPath: string | null;
}

export async function reportItem(
  ctx: Ctx,
  input: ReportInput,
): Promise<Result<{ tagNo: string; matches: number }>> {
  const caller = await whoIs(ctx);
  const today = new Date().toISOString().slice(0, 10);
  if (input.happenedOn > today) return fail("The date can't be in the future.");
  const { data: area } = await supabaseAdmin
    .from("locations")
    .select("id")
    .eq("id", input.areaId)
    .eq("is_demo", caller.isDemo)
    .maybeSingle();
  if (!area) return fail("Pick a place from the list.");
  if (input.photoPath && !input.photoPath.startsWith(`${caller.id}/`)) return fail("That photo can't be used.");

  const { data: item, error } = await supabaseAdmin
    .from("items")
    .insert({
      kind: input.kind,
      category: input.category,
      title: input.title,
      colour: input.colour,
      area_id: input.areaId,
      happened_on: input.happenedOn,
      reporter_id: caller.id,
      last_actor_id: caller.id,
      is_demo: caller.isDemo,
    })
    .select("id, tag_no")
    .single();
  if (error || !item) {
    console.error("[flow] report failed", error?.message);
    return fail("Your report could not be saved.");
  }
  await supabaseAdmin.from("item_private").insert({
    item_id: item.id,
    identifying_marks: input.identifyingMarks,
    contents: input.contents,
    serial_number: input.serialNumber,
    exact_spot: input.exactSpot,
    is_demo: caller.isDemo,
  });
  if (input.photoPath) {
    await supabaseAdmin
      .from("item_photos")
      .insert({ item_id: item.id, storage_path: input.photoPath, is_demo: caller.isDemo });
  }

  // Found items are matched once the desk has them; lost reports are matched straight away.
  let matches = 0;
  if (input.kind === "lost") {
    const full = await loadItem(item.id, caller.isDemo);
    if (full) matches = await runMatching(full, caller);
  }
  return { ok: true, tagNo: item.tag_no, matches };
}

// ---------------------------------------------------------------- desk: receive

export async function receiveItem(ctx: Ctx, itemId: string): Promise<Result<{ matches: number }>> {
  const caller = await whoIs(ctx);
  if (!caller.isStaff) return fail("Only desk staff can receive items.");
  const item = await loadItem(itemId, caller.isDemo);
  if (!item || item.kind !== "found") return fail("That item was not found.");
  if (item.status !== "reported") return fail("This item has already been received.");
  const { data: desk } = await supabaseAdmin
    .from("locations")
    .select("id")
    .eq("kind", "desk")
    .eq("is_demo", caller.isDemo)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!desk) return fail("No help desk is set up yet.");
  const { error } = await supabaseAdmin
    .from("items")
    .update({ status: "deposited", desk_id: desk.id, last_actor_id: caller.id })
    .eq("id", item.id)
    .eq("status", "reported");
  if (error) return fail("The item could not be received.");
  const matches = await runMatching({ ...item, status: "deposited" }, caller);
  return { ok: true, matches };
}

// ---------------------------------------------------------------- claims

async function setItems(ids: (string | null | undefined)[], status: Enums["item_status"], actor: string) {
  const list = ids.filter((id): id is string => Boolean(id));
  if (list.length === 0) return;
  await supabaseAdmin.from("items").update({ status, last_actor_id: actor }).in("id", list);
}

interface ClaimRow {
  id: string;
  status: Enums["claim_status"];
  claimant_id: string;
  found_item_id: string;
  match_id: string | null;
  needs_admin_approval: boolean;
  approved_by: string | null;
  admin_approved_by: string | null;
  check_verdict: string | null;
  answers: { id: string; question: string; answer: string | null; position: number }[];
  match: { lost_item_id: string; score: number; reasons: string[] } | null;
}

async function loadClaim(id: string, isDemo: boolean): Promise<ClaimRow | null> {
  const { data } = await supabaseAdmin
    .from("claims")
    .select(
      "id, status, claimant_id, found_item_id, match_id, needs_admin_approval, approved_by, admin_approved_by, " +
        "check_verdict, answers:claim_answers(id, question, answer, position), " +
        "match:matches(lost_item_id, score, reasons)",
    )
    .eq("id", id)
    .eq("is_demo", isDemo)
    .maybeSingle();
  if (!data) return null;
  const claim = data as unknown as ClaimRow;
  claim.answers.sort((a, b) => a.position - b.position);
  return claim;
}

/** The person who lost something says a suggested match could be theirs. */
export async function startClaim(ctx: Ctx, matchId: string): Promise<Result<{ claimId: string }>> {
  const caller = await whoIs(ctx);
  const { data: match } = await supabaseAdmin
    .from("matches")
    .select("id, status, lost_item_id, found_item_id")
    .eq("id", matchId)
    .eq("is_demo", caller.isDemo)
    .maybeSingle();
  if (!match || match.status !== "suggested") return fail("This match is no longer open.");
  const [lost, found] = await Promise.all([
    loadItem(match.lost_item_id, caller.isDemo),
    loadItem(match.found_item_id, caller.isDemo),
  ]);
  if (!lost || !found || lost.reporter_id !== caller.id) return fail("This match is not yours to claim.");
  if (found.status !== "matched" && found.status !== "deposited") {
    return fail("Someone is already being checked for this item.");
  }

  const questions = cleanQuestions(await writeOwnershipQuestions(await forAi(found)));
  const { data: claim, error } = await supabaseAdmin
    .from("claims")
    .insert({ match_id: match.id, found_item_id: found.id, claimant_id: caller.id, is_demo: caller.isDemo })
    .select("id")
    .single();
  if (error || !claim) return fail("Someone is already being checked for this item.");
  const { error: questionError } = await supabaseAdmin.from("claim_answers").insert(
    questions.map((question, index) => ({
      claim_id: claim.id,
      question,
      position: index + 1,
      is_demo: caller.isDemo,
    })),
  );
  if (questionError) {
    await supabaseAdmin.from("claims").delete().eq("id", claim.id);
    return fail("The ownership questions could not be prepared. Try again.");
  }
  await setItems([lost.id, found.id], "verifying", caller.id);
  return { ok: true, claimId: claim.id };
}

export async function submitAnswers(
  ctx: Ctx,
  claimId: string,
  answers: { id: string; answer: string }[],
): Promise<Result> {
  const caller = await whoIs(ctx);
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim || claim.claimant_id !== caller.id) return fail("That claim was not found.");
  if (claim.status !== "awaiting_answers") return fail("These questions have already been answered.");
  const given = new Map(answers.map((row) => [row.id, row.answer.trim()]));
  const filled = claim.answers.map((row) => ({ ...row, answer: given.get(row.id) ?? "" }));
  if (!answersComplete(filled)) return fail("Please answer every question.");

  for (const row of filled) {
    const { error } = await supabaseAdmin.from("claim_answers").update({ answer: row.answer }).eq("id", row.id);
    if (error) return fail("Your answers could not be saved.");
  }
  const found = await loadItem(claim.found_item_id, caller.isDemo);
  // Advice for the desk only. The claim goes to a person whatever the result.
  const verdict = found ? await checkAnswers(await forAi(found), filled) : null;
  const { error } = await supabaseAdmin
    .from("claims")
    .update({ status: "in_review", check_verdict: verdict })
    .eq("id", claim.id);
  if (error) return fail("Your answers could not be saved.");
  return { ok: true };
}

export async function reviewClaim(
  ctx: Ctx,
  claimId: string,
  decision: "approve" | "reject",
): Promise<Result<{ released: boolean }>> {
  const caller = await whoIs(ctx);
  if (!caller.isStaff) return fail("Only desk staff can decide a claim.");
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim) return fail("That claim was not found.");
  const lostId = claim.match?.lost_item_id ?? null;

  if (decision === "reject") {
    if (claim.claimant_id === caller.id) return fail("You can't decide your own claim.");
    if (claim.status !== "in_review") return fail("This claim is not waiting for a decision.");
    const { error } = await supabaseAdmin.from("claims").update({ status: "rejected" }).eq("id", claim.id);
    if (error) return fail("The decision could not be saved.");
    if (claim.match_id) await supabaseAdmin.from("matches").update({ status: "rejected" }).eq("id", claim.match_id);
    await setItems([claim.found_item_id], "deposited", caller.id);
    await setItems([lostId], "reported", caller.id);
    return { ok: true, released: false };
  }

  const plan = planApproval(
    {
      status: claim.status,
      claimantId: claim.claimant_id,
      needsAdminApproval: claim.needs_admin_approval,
      approvedBy: claim.approved_by,
      adminApprovedBy: claim.admin_approved_by,
      answers: claim.answers,
    },
    caller,
  );
  if (!plan.ok) return plan;
  const { error } = await supabaseAdmin
    .from("claims")
    .update({
      approved_by: plan.approvedBy,
      admin_approved_by: plan.adminApprovedBy,
      ...(plan.release ? { status: "ready_for_pickup" as const } : {}),
    })
    .eq("id", claim.id);
  if (error) {
    console.error("[flow] approval refused", error.message);
    return fail("The approval could not be saved.");
  }
  if (plan.release) {
    if (claim.match_id) await supabaseAdmin.from("matches").update({ status: "confirmed" }).eq("id", claim.match_id);
    await setItems([claim.found_item_id, lostId], "approved", caller.id);
    await setItems([claim.found_item_id, lostId], "ready_for_pickup", caller.id);
  }
  return { ok: true, released: plan.release };
}

// ---------------------------------------------------------------- pickup

export async function showPickupCode(
  ctx: Ctx,
  claimId: string,
): Promise<Result<{ code: string; expiresAt: string }>> {
  const caller = await whoIs(ctx);
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim || claim.claimant_id !== caller.id) return fail("That claim was not found.");
  if (claim.status !== "ready_for_pickup") return fail("This item is not ready for pickup.");
  const code = generatePickupCode();
  const expiresAt = new Date(Date.now() + PICKUP_CODE_HOURS * 3_600_000).toISOString();
  const { error } = await supabaseAdmin.from("pickup_codes").upsert(
    {
      claim_id: claim.id,
      code_hash: await hashPickupCode(claim.id, code),
      expires_at: expiresAt,
      used_at: null,
      is_demo: caller.isDemo,
    },
    { onConflict: "claim_id" },
  );
  if (error) return fail("A pickup code could not be made. Try again.");
  return { ok: true, code, expiresAt };
}

export async function handOver(ctx: Ctx, claimId: string, code: string): Promise<Result> {
  const caller = await whoIs(ctx);
  if (!caller.isStaff) return fail("Only desk staff can hand items over.");
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim) return fail("That claim was not found.");
  if (claim.claimant_id === caller.id) return fail("Someone else at the desk has to hand over your own item.");
  if (claim.status !== "ready_for_pickup") return fail("This item is not ready for pickup.");
  const { data: stored } = await supabaseAdmin
    .from("pickup_codes")
    .select("code_hash, expires_at, used_at")
    .eq("claim_id", claim.id)
    .maybeSingle();
  const check = await checkPickupCode(
    stored ? { codeHash: stored.code_hash, expiresAt: stored.expires_at, usedAt: stored.used_at } : null,
    claim.id,
    code,
  );
  if (!check.ok) return check;
  // Mark the code used first, and only if nobody else just did.
  const { data: used } = await supabaseAdmin
    .from("pickup_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("claim_id", claim.id)
    .is("used_at", null)
    .select("id");
  if (!used || used.length === 0) return fail("This code has already been used.");
  const { error } = await supabaseAdmin.from("claims").update({ status: "collected" }).eq("id", claim.id);
  if (error) return fail("The handover could not be saved.");
  await setItems([claim.found_item_id, claim.match?.lost_item_id], "closed", caller.id);
  return { ok: true };
}

// ---------------------------------------------------------------- disputes

export async function raiseDispute(ctx: Ctx, claimId: string, reason: string): Promise<Result> {
  const caller = await whoIs(ctx);
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim || claim.claimant_id !== caller.id) return fail("That claim was not found.");
  if (claim.status !== "rejected") return fail("Only a claim that was turned down can be looked at again.");
  const { error: claimError } = await supabaseAdmin
    .from("claims")
    .update({ status: "disputed" })
    .eq("id", claim.id);
  if (claimError) return fail("Someone else is now being checked for this item.");
  const { error } = await supabaseAdmin
    .from("disputes")
    .insert({ claim_id: claim.id, raised_by: caller.id, reason, is_demo: caller.isDemo });
  if (error) return fail("Your request could not be saved.");
  await setItems([claim.found_item_id], "disputed", caller.id);
  return { ok: true };
}

export async function resolveDispute(
  ctx: Ctx,
  disputeId: string,
  outcome: "reopen" | "uphold",
): Promise<Result> {
  const caller = await whoIs(ctx);
  if (!caller.isAdmin) return fail("Only an admin can resolve a dispute.");
  const { data: dispute } = await supabaseAdmin
    .from("disputes")
    .select("id, status, claim_id")
    .eq("id", disputeId)
    .eq("is_demo", caller.isDemo)
    .maybeSingle();
  if (!dispute || dispute.status !== "open") return fail("This dispute is already closed.");
  const claim = await loadClaim(dispute.claim_id, caller.isDemo);
  if (!claim) return fail("The claim behind this dispute is gone.");
  const { error: claimError } = await supabaseAdmin
    .from("claims")
    .update(
      outcome === "reopen"
        ? { status: "in_review", approved_by: null, admin_approved_by: null }
        : { status: "rejected" },
    )
    .eq("id", claim.id);
  if (claimError) return fail("The claim could not be updated.");
  await supabaseAdmin
    .from("disputes")
    .update({
      status: "resolved",
      resolved_by: caller.id,
      resolved_at: new Date().toISOString(),
      resolution: outcome === "reopen" ? "Claim reopened for another review." : "Original decision kept.",
    })
    .eq("id", dispute.id);
  await setItems([claim.found_item_id], outcome === "reopen" ? "verifying" : "deposited", caller.id);
  return { ok: true };
}

// ---------------------------------------------------------------- claim page

interface Side {
  tagNo: string;
  title: string;
  facts: PublicFacts;
  details: { label: string; value: string }[];
  photoUrl: string | null;
}

async function side(item: FullItem): Promise<Side> {
  const priv = privateOf(item);
  const rows = [
    { label: "Identifying marks", value: priv?.identifying_marks },
    { label: "Contents", value: priv?.contents },
    { label: "Serial or card number", value: priv?.serial_number },
    { label: "Exact spot", value: priv?.exact_spot },
  ];
  return {
    tagNo: item.tag_no,
    title: item.title,
    facts: publicFacts(item),
    details: rows.flatMap((row) => (row.value ? [{ label: row.label, value: row.value }] : [])),
    photoUrl: await photoUrl(item),
  };
}

export interface ClaimDetail {
  id: string;
  status: Enums["claim_status"];
  viewer: "claimant" | "staff";
  needsAdminApproval: boolean;
  /** The claimant's own lost report, when the claim came from a match. */
  own: { tagNo: string; title: string } | null;
  /** Type, colour, rough area and date of the held item. Safe for the claimant. */
  facts: PublicFacts | null;
  questions: { id: string; question: string; answer: string | null }[];
  staff: {
    found: Side;
    lost: Side | null;
    claimantName: string;
    score: number | null;
    reasons: string[];
    verdict: string | null;
    mediatorApproved: boolean;
    adminApproved: boolean;
    viewerIsAdmin: boolean;
  } | null;
}

/** What one person may see of a claim. The claimant never receives the held item's private details. */
export async function getClaimDetail(ctx: Ctx, claimId: string): Promise<ClaimDetail | null> {
  const caller = await whoIs(ctx);
  const claim = await loadClaim(claimId, caller.isDemo);
  if (!claim) return null;
  const isClaimant = claim.claimant_id === caller.id;
  if (!isClaimant && !caller.isStaff) return null;
  const [found, lost] = await Promise.all([
    loadItem(claim.found_item_id, caller.isDemo),
    claim.match ? loadItem(claim.match.lost_item_id, caller.isDemo) : Promise.resolve(null),
  ]);
  if (!found) return null;

  const base = {
    id: claim.id,
    status: claim.status,
    needsAdminApproval: claim.needs_admin_approval,
    own: lost && lost.reporter_id === claim.claimant_id ? { tagNo: lost.tag_no, title: lost.title } : null,
    facts: publicFacts(found),
    questions: claim.answers.map(({ id, question, answer }) => ({ id, question, answer })),
  };
  if (isClaimant) return { ...base, viewer: "claimant", staff: null };

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("display_name")
    .eq("id", claim.claimant_id)
    .maybeSingle();
  return {
    ...base,
    viewer: "staff",
    staff: {
      found: await side(found),
      lost: lost ? await side(lost) : null,
      claimantName: profile?.display_name ?? "Member",
      score: claim.match ? Number(claim.match.score) : null,
      reasons: claim.match?.reasons ?? [],
      verdict: claim.check_verdict,
      mediatorApproved: claim.approved_by !== null,
      adminApproved: claim.admin_approved_by !== null,
      viewerIsAdmin: caller.isAdmin,
    },
  };
}
