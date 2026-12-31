import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SubscriptionClient from "./subscription-client";

export default async function SubscriptionPage() {
  const supabase = await createClient();
  const { data: claims, error } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (error || !userId) redirect("/login");
  const { data: member } = await supabase.from("business_members")
    .select("business_id,role").eq("user_id", userId).limit(1).single();
  if (!member) redirect("/setup");
  const { data: subscription } = await supabase.from("business_subscriptions")
    .select("plan_code,status,trial_started_at,trial_ends_at,current_period_start,current_period_end").eq("business_id", member.business_id).single();

  return <main className="products-page">
    <header className="products-header">
      <Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36"/><span>BizManager<small>SUBSCRIPTION & BILLING</small></span></Link>
      <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
    </header>
    <section className="products-content">
      <div className="products-title-row"><div><p className="eyebrow">PLANS & BILLING</p><h1>One simple subscription</h1><p className="muted">Your subscription covers your entire business workspace and invited staff.</p></div></div>
      <SubscriptionClient
        status={subscription?.status || "expired"}
        trialStartedAt={subscription?.trial_started_at || null}
        trialEndsAt={subscription?.trial_ends_at || null}
        periodStart={subscription?.current_period_start || null}
        periodEnd={subscription?.current_period_end || null}
        isOwner={member.role === "owner"}
      />
    </section>
  </main>;
}
