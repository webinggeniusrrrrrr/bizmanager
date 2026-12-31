import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createSubscriptionAdmin, isPaidPlan, PLAN_PRICES } from "@/lib/subscription-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const actualBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody);
    if (event.event !== "charge.success" || !event.data?.reference) return NextResponse.json({ received: true });
    const admin = createSubscriptionAdmin();
    const { data: payment } = await admin.from("subscription_payments")
      .select("id,business_id,subscription_id,amount_kobo,status")
      .eq("reference", event.data.reference).single();
    if (!payment || payment.status === "success") return NextResponse.json({ received: true });

    const verify = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(event.data.reference), {
      headers: { Authorization: "Bearer " + secret }, cache: "no-store"
    });
    const result = await verify.json();
    const tx = result.data;
    const planCode = tx?.metadata?.plan_code;
    if (!verify.ok || !result.status || tx?.status !== "success" || tx.currency !== "NGN" ||
        Number(tx.amount) !== Number(payment.amount_kobo) || !isPaidPlan(planCode) ||
        PLAN_PRICES[planCode] !== Number(payment.amount_kobo) ||
        tx.metadata?.business_id !== payment.business_id || tx.metadata?.subscription_id !== payment.subscription_id) {
      return NextResponse.json({ error: "Transaction validation failed." }, { status: 400 });
    }

    await admin.from("subscription_payments").update({
      status: "success", paid_at: tx.paid_at || new Date().toISOString()
    }).eq("id", payment.id).eq("status", "pending");
    await admin.from("business_subscriptions").update({
      plan_code: planCode, status: "active",
      current_period_start: new Date().toISOString(),
      current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
      updated_at: new Date().toISOString()
    }).eq("id", payment.subscription_id).eq("business_id", payment.business_id);
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
