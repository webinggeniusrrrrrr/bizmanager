import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const runtime = "nodejs";

type Business = { id: string; name: string | null; created_at: string };
type Subscription = { business_id: string; status: string; plan_code: string; current_period_end: string | null; trial_ends_at: string | null };
type Payment = { amount_kobo: number; currency: string; status: string; created_at: string; paid_at: string | null };

const money = (amount: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount);
const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }) : "not set";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  const email = String(auth?.claims?.email || "").trim().toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (error || !auth?.claims?.sub || !email || !allowed.includes(email)) return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  let body: { message?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const question = String(body.message || "").trim().slice(0, 1200);
  if (!question) return NextResponse.json({ error: "Enter a question first." }, { status: 400 });

  const admin = createSubscriptionAdmin();
  const [businessCount, businessesResult, subscriptionsResult, paymentsResult] = await Promise.all([
    admin.from("businesses").select("id", { count: "exact", head: true }),
    admin.from("businesses").select("id,name,created_at").order("created_at", { ascending: false }).limit(1000),
    admin.from("business_subscriptions").select("business_id,status,plan_code,current_period_end,trial_ends_at").order("created_at", { ascending: false }).limit(1000),
    admin.from("subscription_payments").select("amount_kobo,currency,status,created_at,paid_at").order("created_at", { ascending: false }).limit(1000)
  ]);
  if (businessCount.error || businessesResult.error || subscriptionsResult.error || paymentsResult.error) return NextResponse.json({ error: "I couldn't read the platform records. Check the database connection and try again." }, { status: 500 });

  const businesses = (businessesResult.data || []) as Business[];
  const subscriptions = (subscriptionsResult.data || []) as Subscription[];
  const payments = (paymentsResult.data || []) as Payment[];
  const successful = payments.filter(p => p.status === "success");
  const now = Date.now();
  const active = subscriptions.filter(s => s.status === "active" && !!s.current_period_end && new Date(s.current_period_end).getTime() > now);
  const trials = subscriptions.filter(s => s.status === "trialing" && !!s.trial_ends_at && new Date(s.trial_ends_at).getTime() > now);
  const expired = subscriptions.filter(s => ["expired", "past_due", "suspended", "cancelled"].includes(s.status) ||
    (s.status === "trialing" && (!s.trial_ends_at || new Date(s.trial_ends_at).getTime() <= now)) ||
    (s.status === "active" && (!s.current_period_end || new Date(s.current_period_end).getTime() <= now)));
  const revenueKobo = successful.reduce((sum, p) => sum + Number(p.amount_kobo || 0), 0);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const monthPayments = successful.filter(p => new Date(p.paid_at || p.created_at).getTime() >= monthStart);
  const monthRevenue = monthPayments.reduce((sum, p) => sum + Number(p.amount_kobo || 0), 0);
  const statusCounts = subscriptions.reduce<Record<string, number>>((acc, s) => { acc[s.status] = (acc[s.status] || 0) + 1; return acc; }, {});
  const q = question.toLowerCase();
  const lines: string[] = [];
  const totalBusinesses = businessCount.count ?? businesses.length;
  const recentBusinesses = businesses.slice(0, 10);
  const recentPayments = successful.slice(0, 10);
  const isSummary = /summary|overview|performance|how.*doing|platform health|status of bizmanager/.test(q);
  const isBusiness = /business|registration|registered|sign.?up|workspace/.test(q);
  const isPayment = /payment|revenue|income|earning|money|transaction|sales/.test(q);
  const isSubscription = /subscription|plan|trial|expire|expired|renew|active|cancel|suspend|past.?due/.test(q);

  if (isSummary || (!isBusiness && !isPayment && !isSubscription)) {
    lines.push("Here is the latest BizManager database snapshot:");
    lines.push(`• Registered businesses: ${totalBusinesses}`);
    lines.push(`• Active paid subscriptions: ${active.length}`);
    lines.push(`• Active free trials: ${trials.length}`);
    lines.push(`• Expired, overdue or suspended subscriptions: ${expired.length}`);
    lines.push(`• Successful payment records: ${successful.length}`);
    lines.push(`• Successful payment value in the loaded records: ${money(revenueKobo / 100)}`);
    lines.push(`• Successful payments this month: ${monthPayments.length} (${money(monthRevenue / 100)})`);
  }
  if (isBusiness && !isSummary) {
    lines.push(`Registered businesses: ${totalBusinesses} in total.`);
    if (/recent|latest|new|list|name/.test(q)) {
      lines.push("Most recently registered businesses:");
      lines.push(...recentBusinesses.map(b => `• ${b.name || "Unnamed business"} — joined ${date(b.created_at)}`));
    } else {
      lines.push(`The latest ${businesses.length} business records were loaded for analysis.`);
    }
  }
  if (isPayment && !isSummary) {
    lines.push(`Successful payments in the loaded records: ${successful.length}.`);
    lines.push(`Total successful payment value: ${money(revenueKobo / 100)}.`);
    lines.push(`Successful payments this month: ${monthPayments.length}, worth ${money(monthRevenue / 100)}.`);
    if (/recent|latest|list|last/.test(q)) {
      lines.push("Latest successful payments:");
      lines.push(...recentPayments.map(p => `• ${money(Number(p.amount_kobo || 0) / 100)} — ${date(p.paid_at || p.created_at)}`));
    }
  }
  if (isSubscription && !isSummary) {
    lines.push(`Active paid subscriptions: ${active.length}.`);
    lines.push(`Active free trials: ${trials.length}.`);
    lines.push(`Expired, overdue or suspended subscriptions: ${expired.length}.`);
    lines.push("Recorded subscription statuses:");
    lines.push(...Object.entries(statusCounts).map(([status, count]) => `• ${status}: ${count}`));
    if (/expir|ending|soon|attention/.test(q)) {
      const upcoming = subscriptions.filter(s => {
        const end = s.status === "trialing" ? s.trial_ends_at : s.current_period_end;
        const time = end ? new Date(end).getTime() : NaN;
        return Number.isFinite(time) && time > now && time <= now + 7 * 86400000;
      });
      lines.push(`Subscriptions/trials ending within 7 days: ${upcoming.length}.`);
    }
  }

  lines.push("");
  lines.push("Data note: this answer is calculated directly from BizManager's database. Business total uses the database exact count; the detailed business, subscription and payment analysis uses up to the latest 1,000 records per table. This assistant does not call an external AI service and cannot infer information that is not stored in those records.");
  return NextResponse.json({ answer: lines.join("\n") });
}
