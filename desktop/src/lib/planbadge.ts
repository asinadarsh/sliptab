/** Which plan badge the edge strip shows, from the licence and sync state. Pure, so it is tested
 *  on its own (planbadge.test.ts). Days are whole days left, rounded up; the last day counts as 1. */
export type PlanBadge =
  | { kind: "premium"; until: number | null }
  | { kind: "trial"; days: number; until: number }
  | { kind: "ending"; days: number; until: number }
  | { kind: "expired" }
  | null;

export function planBadge(o: { locked: boolean; trialEndsAt: number | null; paidUntil: number | null; now: number }): PlanBadge {
  if (o.paidUntil && o.paidUntil > o.now) return { kind: "premium", until: o.paidUntil };
  if (o.locked) return { kind: "expired" };
  if (!o.trialEndsAt) return null; // owned for good (an early account), or not activated
  if (o.trialEndsAt <= o.now) return { kind: "expired" };
  const days = Math.max(1, Math.ceil((o.trialEndsAt - o.now) / 86_400_000));
  return days <= 7 ? { kind: "ending", days, until: o.trialEndsAt } : { kind: "trial", days, until: o.trialEndsAt };
}
