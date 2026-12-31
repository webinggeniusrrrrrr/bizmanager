import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

type Subscription = {
  id: string;
  business_id: string;
  plan_code: string;
  status: string;
  current_period_end: string | null;
  trial_ends_at: string | null;
  created_at: string;
};

type Payment = {
  id: string;
  business_id: string;
  amount_kobo: number;
  currency: string;
  status: string;
  reference: string;
  paid_at: string | null;
  created_at: string;
};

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
    admin.from("business_subscriptions").select("id,business_id,plan_code,status,current_period_end,trial_ends_at,created_at").order("created_at", { ascending: false }).limit(200),
    admin.from("subscription_payments").select("id,business_id,amount_kobo,currency,status,reference,paid_at,created_at").order("created_at", { ascending: false }).limit(100),
    admin.from("businesses").select("id,name,created_at").order("created_at", { ascending: false }).limit(200),
  ]);

  if (businessCount.error || subscriptionsResult.error || paymentsResult.error || businessesResult.error) {
    throw new Error("Admin dashboard data could not be loaded.");
  }

  const subscriptions = (subscriptionsResult.data || []) as Subscription[];
  const payments = (paymentsResult.data || []) as Payment[];
  const businesses = businessesResult.data || [];
  const businessNames = new Map(businesses.map((business) => [business.id, business.name || "Unnamed business"]));
  const active = subscriptions.filter((item) => item.status === "active").length;
  const trialing = subscriptions.filter((item) => item.status === "trialing").length;
  const expired = subscriptions.filter((item) => ["expired", "past_due", "cancelled"].includes(item.status) || (item.status === "trialing" && item.trial_ends_at && new Date(item.trial_ends_at).getTime() <= Date.now())).length;
  const successfulPayments = payments.filter((item) => item.status === "success");
  const revenueKobo = successfulPayments.reduce((sum, item) => sum + Number(item.amount_kobo || 0), 0);
  const money = (kobo: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(kobo / 100);
  const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";

  return <main className="products-page">
    <header className="products-header">
      <Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36"/><span>BizManager<small>SUPER ADMIN</small></span></Link>
      <Link className="secondary-button" href="/dashboard">Business dashboard</Link>
    </header>
    <section className="products-content">
      <div className="products-title-row"><div><p className="eyebrow">PLATFORM CONTROL</p><h1>Admin dashboard</h1><p className="muted">Private overview of BizManager businesses, subscriptions and payments.</p></div></div>
      <div className="dashboard-metrics">
        <article className="dashboard-metric dashboard-metric-primary"><span>Registered businesses</span><strong>{businessCount.count || 0}</strong><small>Business workspaces</small></article>
        <article className="dashboard-metric"><span>Active subscriptions</span><strong>{active}</strong><small>Paid subscriptions</small></article>
        <article className="dashboard-metric"><span>Free trials</span><strong>{trialing}</strong><small>Currently trialing</small></article>
        <article className="dashboard-metric"><span>Expired / inactive</span><strong>{expired}</strong><small>Expired, past due or cancelled</small></article>
        <article className="dashboard-metric"><span>Successful payment value</span><strong>{money(revenueKobo)}</strong><small>From latest 100 payment records</small></article>
      </div>
      <section className="products-section" id="businesses">
        <div className="products-title-row"><div><h2>Registered businesses</h2><p className="muted">Latest {businesses.length} business workspaces.</p></div></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Business name</th><th>Registered</th></tr></thead><tbody>
          {businesses.map((business) => <tr key={business.id}><td>{business.name || "Unnamed business"}</td><td>{date(business.created_at)}</td></tr>)}
          {!businesses.length && <tr><td colSpan={2}>No businesses found.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="products-section" id="subscriptions">
        <div className="products-title-row"><div><h2>Business subscriptions</h2><p className="muted">Latest {subscriptions.length} subscription records.</p></div></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Business</th><th>Plan</th><th>Status</th><th>Expires</th></tr></thead><tbody>
          {subscriptions.map((item) => <tr key={item.id}><td>{businessNames.get(item.business_id) || "Business workspace"}</td><td>{item.plan_code === "business_plus" ? "₦15,000 / 30 days" : item.plan_code.replaceAll("_", " ")}</td><td><span className="status-pill">{item.status}</span></td><td>{date(item.current_period_end)}</td></tr>)}
          {!subscriptions.length && <tr><td colSpan={4}>No subscription records found.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="products-section" id="payments">
        <div className="products-title-row"><div><h2>Recent payments</h2><p className="muted">Latest {payments.length} Paystack payment records.</p></div></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Business</th><th>Amount</th><th>Status</th><th>Reference</th><th>Date</th></tr></thead><tbody>
          {payments.map((item) => <tr key={item.id}><td>{businessNames.get(item.business_id) || "Business workspace"}</td><td>{money(Number(item.amount_kobo || 0))}</td><td><span className="status-pill">{item.status}</span></td><td>{item.reference}</td><td>{date(item.paid_at || item.created_at)}</td></tr>)}
          {!payments.length && <tr><td colSpan={5}>No payment records found.</td></tr>}
        </tbody></table></div>
      </section>
      <p className="muted">Admin access is restricted to email addresses listed in the ADMIN_EMAILS environment variable.</p>
    </section>
  </main>;
}
