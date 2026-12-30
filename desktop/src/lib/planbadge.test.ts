import { test } from "node:test";
import assert from "node:assert/strict";
import { planBadge } from "./planbadge.ts";

const D = 86_400_000, now = 1_800_000_000_000;
test("plan badge states", () => {
  assert.deepEqual(planBadge({ locked: false, trialEndsAt: null, paidUntil: now + 30 * D, now }), { kind: "premium", until: now + 30 * D });
  assert.deepEqual(planBadge({ locked: false, trialEndsAt: now + 12 * D, paidUntil: null, now }), { kind: "trial", days: 12, until: now + 12 * D });
  assert.equal(planBadge({ locked: false, trialEndsAt: now + 7 * D, paidUntil: null, now })?.kind, "ending");
  assert.deepEqual(planBadge({ locked: false, trialEndsAt: now + 3_600_000, paidUntil: null, now }), { kind: "ending", days: 1, until: now + 3_600_000 });
  assert.deepEqual(planBadge({ locked: true, trialEndsAt: now - D, paidUntil: null, now }), { kind: "expired" });
  assert.deepEqual(planBadge({ locked: false, trialEndsAt: now - 1, paidUntil: null, now }), { kind: "expired" });
  assert.equal(planBadge({ locked: false, trialEndsAt: null, paidUntil: null, now }), null, "owned for good: no badge");
  assert.equal(planBadge({ locked: true, trialEndsAt: now - D, paidUntil: now + D, now })?.kind, "premium", "a payment wins over a lock");
});
