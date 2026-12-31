import { createClient } from "@supabase/supabase-js";

export function createSubscriptionAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Subscription payment setup is incomplete. Add SUPABASE_SERVICE_ROLE_KEY in Vercel.");
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export const PLAN_PRICES = {
  professional: 1_000_000,
  business_plus: 1_500_000,
} as const;

export type PaidPlan = keyof typeof PLAN_PRICES;

export function isPaidPlan(value: unknown): value is PaidPlan {
  return value === "professional" || value === "business_plus";
}
