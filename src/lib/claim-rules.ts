// The release rules, in one place. The database enforces the same rules with a trigger
// (guard_claim); these decide what the server does and what it tells people.
import type { AppRole } from "@/lib/roles";

export interface ClaimState {
  status: string;
  claimantId: string;
  needsAdminApproval: boolean;
  approvedBy: string | null;
  adminApprovedBy: string | null;
  answers: { answer: string | null }[];
}

export interface Actor {
  id: string;
  roles: readonly AppRole[];
}

export function answersComplete(answers: { answer: string | null }[]): boolean {
  return answers.length > 0 && answers.every((row) => (row.answer ?? "").trim() !== "");
}

/**
 * Whether an item may be handed back. A match score is deliberately not an input:
 * only answered questions and people's approvals count.
 */
export function canRelease(claim: Omit<ClaimState, "status" | "claimantId">): boolean {
  if (!answersComplete(claim.answers)) return false;
  if (!claim.approvedBy) return false;
  if (claim.needsAdminApproval && !claim.adminApprovedBy) return false;
  return true;
}

export type ApprovalPlan =
  | { ok: true; approvedBy: string | null; adminApprovedBy: string | null; release: boolean }
  | { ok: false; error: string };

/** What happens when someone at the desk presses "Approve". */
export function planApproval(claim: ClaimState, actor: Actor): ApprovalPlan {
  const isAdmin = actor.roles.includes("admin");
  const isStaff = isAdmin || actor.roles.includes("mediator");
  if (!isStaff) return { ok: false, error: "Only desk staff can approve a claim." };
  if (actor.id === claim.claimantId) return { ok: false, error: "You can't approve your own claim." };
  if (claim.status !== "in_review") return { ok: false, error: "This claim is not waiting for a decision." };
  if (!answersComplete(claim.answers)) {
    return { ok: false, error: "Every ownership question must be answered first." };
  }

  let { approvedBy, adminApprovedBy } = claim;
  if (claim.needsAdminApproval && isAdmin && !adminApprovedBy && approvedBy !== actor.id) {
    adminApprovedBy = actor.id;
  } else if (!approvedBy && adminApprovedBy !== actor.id) {
    approvedBy = actor.id;
  } else if (claim.needsAdminApproval && !adminApprovedBy && !isAdmin) {
    return { ok: false, error: "The desk lead still has to sign this one off." };
  } else if (claim.needsAdminApproval) {
    return { ok: false, error: "A second person has to approve valuables and ID cards." };
  } else {
    return { ok: false, error: "This claim is already approved." };
  }

  const release = canRelease({ ...claim, approvedBy, adminApprovedBy });
  return { ok: true, approvedBy, adminApprovedBy, release };
}

/** Used when questions can't be written from the item's details. */
export const FALLBACK_QUESTIONS = [
  "Describe any marks, stickers, scratches or damage on it.",
  "What was inside it or attached to it?",
  "Where exactly did you last have it?",
] as const;

/** Keeps two or three short, distinct questions; falls back to the standard ones. */
export function cleanQuestions(raw: readonly string[] | null): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const entry of raw ?? []) {
    const question = entry.trim().slice(0, 200);
    const key = question.toLowerCase();
    if (question.length < 8 || seen.has(key)) continue;
    seen.add(key);
    kept.push(question);
    if (kept.length === 3) break;
  }
  return kept.length >= 2 ? kept : [...FALLBACK_QUESTIONS];
}
