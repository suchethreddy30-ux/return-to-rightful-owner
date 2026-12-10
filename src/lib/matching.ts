// Rules for suggesting that a lost report and a handed-in item are the same thing.
// A score is only ever a suggestion: releasing an item is decided in claim-rules.ts.
export interface MatchFacts {
  category: string;
  colour: string | null;
  areaId: string | null;
  /** YYYY-MM-DD */
  happenedOn: string;
  title: string;
}

export interface RuleScore {
  score: number;
  reasons: string[];
}

/** A pair is stored as a possible match at or above this score. */
export const MATCH_THRESHOLD = 0.55;
/** Pairs below this rule score are not worth a closer look. */
export const SHORTLIST_THRESHOLD = 0.4;
export const SHORTLIST_SIZE = 3;

const STOP_WORDS = new Set(["a", "an", "the", "of", "on", "in", "with", "and", "my", "case"]);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word)),
  );
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Compares the facts both reports share: type, colour, place, date and wording. */
export function ruleScore(lost: MatchFacts, found: MatchFacts): RuleScore {
  const reasons: string[] = [];
  const days = dayDiff(lost.happenedOn, found.happenedOn);
  // Something cannot be handed in before it was lost (one day of slack for unsure dates).
  if (Number.isNaN(days) || days < -1) return { score: 0, reasons };

  let score = 0;
  const sameCategory = lost.category === found.category;
  if (sameCategory) {
    score += 0.35;
    reasons.push("Same type of item");
  }
  const lostColour = lost.colour?.trim().toLowerCase();
  if (lostColour && lostColour === found.colour?.trim().toLowerCase()) {
    score += 0.15;
    reasons.push("Same colour");
  }
  if (lost.areaId && lost.areaId === found.areaId) {
    score += 0.2;
    reasons.push("Same area");
  }
  if (days <= 0) {
    score += 0.15;
    reasons.push("Found the same day");
  } else if (days <= 7) {
    score += 0.15 * (1 - days / 10);
    reasons.push(days === 1 ? "Found one day later" : `Found ${days} days later`);
  }
  const a = words(lost.title);
  const b = words(found.title);
  const shared = [...a].filter((word) => b.has(word)).length;
  const union = new Set([...a, ...b]).size;
  if (union > 0 && shared > 0) {
    score += 0.15 * (shared / union);
    if (shared / union >= 0.4) reasons.push("Similar description");
  }
  // A different type of item is a weak pairing unless one side was unsure ("other").
  if (!sameCategory && lost.category !== "other" && found.category !== "other") score *= 0.4;
  return { score: Math.round(score * 1000) / 1000, reasons };
}

/** The few candidates worth a closer look, best first. */
export function shortlist<T extends { rule: RuleScore }>(candidates: T[]): T[] {
  return candidates
    .filter((candidate) => candidate.rule.score >= SHORTLIST_THRESHOLD)
    .sort((x, y) => y.rule.score - x.rule.score)
    .slice(0, SHORTLIST_SIZE);
}

/** Blends the rule score with the closer look at descriptions and photos, when there is one. */
export function combineScores(rule: number, closerLook: number | null): number {
  if (closerLook === null || Number.isNaN(closerLook)) return rule;
  const clamped = Math.min(1, Math.max(0, closerLook));
  return Math.round((0.4 * rule + 0.6 * clamped) * 1000) / 1000;
}

export function isPossibleMatch(score: number): boolean {
  return score >= MATCH_THRESHOLD;
}
