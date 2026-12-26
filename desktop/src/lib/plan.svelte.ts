import { invoke } from "@tauri-apps/api/core";

/** What the plan costs, as the server says (it reads the payment provider), so the app never
 *  carries a price. The last answer is kept for offline starts; before any answer the texts
 *  leave the price out. */
export type Plan = { price: string; period: string; trial_days: number; offer: string };

const KEY = "sliptab-plan";
const saved = (): Plan | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.offer === "string" && v.offer ? v : null;
  } catch {
    return null;
  }
};

export const plan = $state<{ now: Plan | null }>({ now: saved() });

export async function loadPlan() {
  const p = await invoke<Plan | null>("plan_info").catch(() => null);
  if (!p || !p.offer) return;
  plan.now = p;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}

/** "14 days free, then $9 a year", or "" while unknown. */
export const offer = () => plan.now?.offer ?? "";
/** "$9 a year", or "" while unknown. */
export const price = () => (plan.now ? `${plan.now.price} ${plan.now.period}` : "");
/** "14-day free trial", or "free trial" while unknown. */
export const trial = () => (plan.now?.trial_days ? `${plan.now.trial_days}-day free trial` : "free trial");
/** First letter up, for an offer that starts a sentence. */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
