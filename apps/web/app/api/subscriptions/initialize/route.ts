import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin, isPaidPlan, PLAN_PRICES } from "@/lib/subscription-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (authError || !userId) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

    const body = await request.json();
    if (!isPaidPlan(body.plan)) return NextResponse.json({ error: "Choose a valid paid plan." }, { status: 400 });
    const plan = body.plan as keyof typeof PLAN_PRICES;

    const { data: member } = await supabase.from("business_members")
      .select("business_id,role").eq("user_id", userId).limit(1).single();
    if (!member || member.role !== "owner") return NextResponse.json({ error: "Only the business owner can manage its subscription." }, { status: 403 });

    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return NextResponse.json({ error: "Paystack is not configured yet. Add PAYSTACK_SECRET_KEY in Vercel." }, { status: 503 });

    const admin = createSubscriptionAdmin();
    const { data: subscription, error: subError } = await admin.from("business_subscriptions")
      .select("id,plan_code,status,current_period_end").eq("business_id", member.business_id).single();
    if (subError || !subscription) return NextResponse.json({ error: "Subscription record could not be found." }, { status: 500 });

    const { data: profile } = await admin.auth.admin.getUserById(userId);
    const email = profile.user?.email;
    if (!email) return NextResponse.json({ error: "Your account needs a valid email address for payment." }, { status: 400 });

    const reference = "BM-" + crypto.randomUUID().replaceAll("-", "");
    const amount = PLAN_PRICES[plan];
    const origin = new URL(request.url).origin;

    const { error: paymentError } = await admin.from("subscription_payments").insert({
      business_id: member.business_id,
      subscription_id: subscription.id,
      reference,
      amount_kobo: amount,
      currency: "NGN",
      status: "pending"
    });
    if (paymentError) return NextResponse.json({ error: "Could not create payment record." }, { status: 500 });

    const paystackResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount,
        currency: "NGN",
        reference,
        callback_url: origin + "/subscription?reference=" + encodeURIComponent(reference),
        metadata: { business_id: member.business_id, subscription_id: subscription.id, plan_code: plan }
      }),
      cache: "no-store"
    });
    const result = await paystackResponse.json();
    if (!paystackResponse.ok || !result.status || !result.data?.authorization_url) {
      await admin.from("subscription_payments").update({ status: "failed" }).eq("reference", reference);
      return NextResponse.json({ error: result.message || "Paystack could not initialize this payment." }, { status: 502 });
    }
    return NextResponse.json({ authorizationUrl: result.data.authorization_url });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Payment initialization failed." }, { status: 500 });
  }
}
