import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";
import AdminBusinessActions from "./admin-business-actions";

type Business = { id: string; name: string | null; created_at: string };
type Subscription = { id: string; business_id: string; plan_code: string; status: string; current_period_start: string | null; current_period_end: string | null; trial_started_at: string | null; trial_ends_at: string | null; created_at: string };
type Payment = { id: string; business_id: string; amount_kobo: number; currency: string; status: string; reference: string; paid_at: string | null; created_at: string };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  const email = String(auth?.claims?.email || "").trim().toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (error || !auth?.claims?.sub) redirect("/admin/login");
  if (!email || !allowed.includes(email)) redirect("/dashboard");

  const admin = createSubscriptionAdmin();
  const [businessCount, subscriptionsResult, paymentsResult, businessesResult] = await Promise.all([
    admin.from("businesses").select("id", { count: "exact", head: true }),
    admin.from("business_subscriptions").select("id,business_id,plan_code,status,current_period_start,current_period_end,trial_started_at,trial_ends_at,created_at").order("created_at", { ascending: false }).limit(500),
    admin.from("subscription_payments").select("id,business_id,amount_kobo,currency,status,reference,paid_at,created_at").order("created_at", { ascending: false }).limit(200),
    admin.from("businesses").select("id,name,created_at").order("created_at", { ascending: false }).limit(500),
  ]);
  if (businessCount.error || subscriptionsResult.error || paymentsResult.error || businessesResult.error) throw new Error("Admin dashboard data could not be loaded.");
  const businesses = (businessesResult.data || []) as Business[];
  const subscriptions = (subscriptionsResult.data || []) as Subscription[];
  const payments = (paymentsResult.data || []) as Payment[];
  const businessNames = new Map(businesses.map((item) => [item.id, item.name || "Unnamed business"]));
  const subscriptionByBusiness = new Map(subscriptions.map((item) => [item.business_id, item]));
  const active = subscriptions.filter((item) => item.status === "active" && !!item.current_period_end && new Date(item.current_period_end).getTime() > Date.now()).length;
  const trialing = subscriptions.filter((item) => item.status === "trialing" && !!item.trial_ends_at && new Date(item.trial_ends_at).getTime() > Date.now()).length;
  const expired = subscriptions.filter((item) => item.status === "suspended" || ["expired", "past_due", "cancelled"].includes(item.status) ||
    (item.status === "trialing" && (!item.trial_ends_at || new Date(item.trial_ends_at).getTime() <= Date.now())) ||
    (item.status === "active" && (!item.current_period_end || new Date(item.current_period_end).getTime() <= Date.now()))).length;
  const revenueKobo = payments.filter((item) => item.status === "success").reduce((sum, item) => sum + Number(item.amount_kobo || 0), 0);
  const money = (kobo: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(kobo / 100);
  const date = (value: string | null) => value ? new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }) : "—";

  return <div className="admin-content">
    <div className="admin-heading"><div><p className="eyebrow">PLATFORM OVERVIEW</p><h1>Admin dashboard</h1><p className="muted">A quick view of BizManager platform activity.</p></div><Link className="secondary-button" href="/dashboard">Business dashboard</Link></div>
    <div className="admin-metrics">
      <article className="admin-metric admin-metric-primary"><span>Registered businesses</span><strong>{businessCount.count || 0}</strong><small>All workspaces</small></article>
      <article className="admin-metric"><span>Active subscriptions</span><strong>{active}</strong><small>Paid access currently valid</small></article>
      <article className="admin-metric"><span>Successful payments</span><strong>{money(revenueKobo)}</strong><small>From {payments.filter((p)=>p.status==="success").length} successful records</small></article>
    </div>
    <div className="admin-status-strip"><span><b>{trialing}</b> active free trials</span><span><b>{expired}</b> expired or suspended</span><span><b>{payments.length}</b> recent payment records</span></div>
    <section className="admin-quick-pages">
      <h2>Admin management</h2><p>Open a dedicated workspace to manage each part of the platform.</p>
      <div className="admin-quick-grid">
        <Link href="/admin/businesses"><span>▣</span><b>Businesses</b><small>View workspaces and manage access</small></Link>
        <Link href="/admin/subscriptions"><span>◷</span><b>Subscriptions</b><small>Review plans, trials and renewals</small></Link>
        <Link href="/admin/payments"><span>₦</span><b>Payments</b><small>Check payment records and status</small></Link>
      </div>
    </section>
    <p className="admin-footnote">Admin access is restricted to approved email addresses. Workspace deletion permanently removes its records.</p>
  </div>;
}