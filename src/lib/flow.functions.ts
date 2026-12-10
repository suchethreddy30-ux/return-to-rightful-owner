import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  getClaimDetail,
  handOver,
  raiseDispute,
  receiveItem,
  reportItem,
  resolveDispute,
  reviewClaim,
  showPickupCode,
  startClaim,
  submitAnswers,
} from "./flow.server";
import { reportSchema } from "./report-schema";

const id = z.string().uuid();

export const reportItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => reportSchema.parse(d))
  .handler(async ({ data, context }) => reportItem(context, data));

export const receiveItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ itemId: id }).parse(d))
  .handler(async ({ data, context }) => receiveItem(context, data.itemId));

export const startClaimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ matchId: id }).parse(d))
  .handler(async ({ data, context }) => startClaim(context, data.matchId));

export const submitAnswersFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        claimId: id,
        answers: z.array(z.object({ id, answer: z.string().trim().min(1).max(500) })).min(1).max(10),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => submitAnswers(context, data.claimId, data.answers));

export const reviewClaimFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: id, decision: z.enum(["approve", "reject"]) }).parse(d))
  .handler(async ({ data, context }) => reviewClaim(context, data.claimId, data.decision));

export const showPickupCodeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: id }).parse(d))
  .handler(async ({ data, context }) => showPickupCode(context, data.claimId));

export const handOverFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: id, code: z.string().trim().max(12) }).parse(d))
  .handler(async ({ data, context }) => handOver(context, data.claimId, data.code));

export const raiseDisputeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: id, reason: z.string().trim().min(10).max(1000) }).parse(d))
  .handler(async ({ data, context }) => raiseDispute(context, data.claimId, data.reason));

export const resolveDisputeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ disputeId: id, outcome: z.enum(["reopen", "uphold"]) }).parse(d))
  .handler(async ({ data, context }) => resolveDispute(context, data.disputeId, data.outcome));

export const getClaimDetailFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ claimId: id }).parse(d))
  .handler(async ({ data, context }) => getClaimDetail(context, data.claimId));
