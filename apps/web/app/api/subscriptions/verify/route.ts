import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin, isPaidPlan, PLAN_PRICES } from "@/lib/subscription-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims, error: authError } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (authError || !userId) return NextResponse.json({ error: "Please sign in to verify your payment." }, { status: 401 });

    const { reference } = await request.json();
    if (typeof reference !== "string" || !/^BM-[a-f0-9]{32}$/.test(reference)) {
      return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 });
    }
    const { data: member } = await supabase.from("business_members")
      .select("business_id,role").eq("user_id", userId).limit(1).single();
    if (!member || member.role !== "owner") return NextResponse.json({ error: "Only the business owner can verify subscription payments." }, { status: 403 });

    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return NextResponse.json({ error: "Paystack is not configured yet." }, { status: 503 });
    const admin = createSubscriptionAdmin();
    const { data: payment, error: paymentError } = await admin.from("subscription_payments")
      .select("id,business_id,subscription_id,amount_kobo,status").eq("reference", reference)
      .eq("business_id", member.business_id).single();
    if (paymentError || !payment) return NextResponse.json({ error: "Payment record not found for this business." }, { status: 404 });
    if (payment.status === "success") return NextResponse.json({ success: true, message: "This payment was already applied." });

    const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { Authorization: "Bearer " + secret }, cache: "no-store"
    });
    const result = await response.json();
    const transaction = result.data;
    if (!response.ok || !result.status || transaction?.status !== "success" ||
        Number(transaction.amount) !== Number(payment.amount_kobo) || transaction.currency !== "NGN" ||
        transaction.reference !== reference) {
      return NextResponse.json({ error: "Paystack has not confirmed a matching successful payment." }, { status: 402 });
    }

    const planCode = transaction.metadata?.plan_code;
    if (!isPaidPlan(planCode) || PLAN_PRICES[planCode] !== Number(payment.amount_kobo) ||
        transaction.metadata?.business_id !== member.business_id ||
        transaction.metadata?.subscription_id !== payment.subscription_id) {
      return NextResponse.json({ error: "Payment details do not match the selected subscription." }, { status: 400 });
    }

    const now = new Date();
    const { error: updatePaymentError } = await admin.from("subscription_payments")
      .update({ status: "success", paid_at: transaction.paid_at || now.toISOString() })
      .eq("id", payment.id).eq("status", "pending");
    if (updatePaymentError) return NextResponse.json({ error: "Payment was verified but its record could not be updated. Contact support before paying again." }, { status: 500 });

    const { error: updateSubError } = await admin.from("business_subscriptions").update({
      plan_code: planCode,
      status: "active",
      current_period_start: now.toISOString(),
      current_period_end: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: now.toISOString()
    }).eq("id", payment.subscription_id).eq("business_id", member.business_id);
    if (updateSubError) return NextResponse.json({ error: "Payment was received, but subscription activation needs support." }, { status: 500 });

    return NextResponse.json({ success: true, message: "Payment verified. Your " + (planCode === "professional" ? "Professional" : "Business Plus") + " plan is active for 30 days." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Payment verification failed." }, { status: 500 });
  }
}
