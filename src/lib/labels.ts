import type { Tone } from "@/components/claim-tag";
import type { Database } from "@/integrations/supabase/types";

type Enums = Database["public"]["Enums"];

export const itemStatusLabel: Record<Enums["item_status"], string> = {
  reported: "Reported",
  deposited: "Held at desk",
  matched: "Possible match",
  verifying: "Checking ownership",
  approved: "Approved",
  ready_for_pickup: "Ready for pickup",
  closed: "Closed",
  disputed: "In dispute",
};

export const itemStatusTone: Record<Enums["item_status"], Tone> = {
  reported: "ink",
  deposited: "green",
  matched: "mustard",
  verifying: "mustard",
  approved: "green",
  ready_for_pickup: "green",
  closed: "ink",
  disputed: "clay",
};

export const claimStatusLabel: Record<Enums["claim_status"], string> = {
  awaiting_answers: "Awaiting answers",
  in_review: "In review",
  approved: "Approved",
  ready_for_pickup: "Ready for pickup",
  collected: "Collected",
  rejected: "Not approved",
  disputed: "In dispute",
};

export const claimStatusTone: Record<Enums["claim_status"], Tone> = {
  awaiting_answers: "mustard",
  in_review: "ink",
  approved: "green",
  ready_for_pickup: "green",
  collected: "ink",
  rejected: "clay",
  disputed: "clay",
};

export const categoryLabel: Record<Enums["item_category"], string> = {
  bag: "Bag",
  electronics: "Electronics",
  clothing: "Clothing",
  keys: "Keys",
  id_card: "ID card",
  valuable: "Valuable",
  book: "Book",
  bottle: "Bottle",
  other: "Other",
};

export function shortDate(isoDate: string): string {
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
