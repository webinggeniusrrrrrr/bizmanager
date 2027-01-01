import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  const email = String(auth?.claims?.email || "").trim().toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (error || !auth?.claims?.sub || !email || !allowed.includes(email)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: { businessId?: string; action?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const businessId = String(body.businessId || "");
  const action = String(body.action || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId)) {
    return NextResponse.json({ error: "Invalid business." }, { status: 400 });
  }
  if (!["activate", "extend", "suspend", "delete"].includes(action)) {
    return NextResponse.json({ error: "Unknown admin action." }, { status: 400 });
  }

  const admin = createSubscriptionAdmin();
  const { data: business, error: businessError } = await admin.from("businesses").select("id").eq("id", businessId).maybeSingle();
  if (businessError || !business) return NextResponse.json({ error: "Business not found." }, { status: 404 });

  if (action === "delete") {
    const { error: deleteError } = await admin.from("businesses").delete().eq("id", businessId);
    if (deleteError) return NextResponse.json({ error: "Business could not be deleted. " + deleteError.message, }, { status: 500 });
    return NextResponse.json({ success: true, message: "Business account and its workspace data were deleted." });
  }

  const { data: subscription, error: subscriptionError } = await admin.from("business_subscriptions")
    .select("id,status,current_period_end").eq("business_id", businessId).maybeSingle();
  if (subscriptionError || !subscription) return NextResponse.json({ error: "Subscription record not found." }, { status: 404 });

  if (action === "suspend") {
    const { error: updateError } = await admin.from("business_subscriptions").update({ status: "expired", updated_at: new Date().toISOString() }).eq("id", subscription.id);
    if (updateError) return NextResponse.json({ error: "Could not suspend this business." }, { status: 500 });
    return NextResponse.json({ success: true, message: "Business access suspended. Restore access to reactivate its subscription." });
  }

  const now = new Date();
  const existingEnd = subscription.current_period_end ? new Date(subscription.current_period_end) : now;
  const start = action === "extend" && existingEnd > now ? existingEnd : now;
  const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  const { error: updateError } = await admin.from("business_subscriptions").update({
    plan_code: "business_plus",
    status: "active",
    current_period_start: start.toISOString(),
    current_period_end: end.toISOString(),
    updated_at: now.toISOString()
  }).eq("id", subscription.id);
  if (updateError) return NextResponse.json({ error: "Could not update this subscription." }, { status: 500 });
  return NextResponse.json({ success: true, message: action === "extend" ? "Subscription extended by 30 days." : "Subscription activated for 30 days." });
}
