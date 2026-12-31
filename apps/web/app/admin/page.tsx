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
  const date = (value: string | null) => value ? new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

  return <main className="products-page"><section className="products-content">
    <div className="products-title-row"><div><p className="eyebrow">PLATFORM CONTROL</p><h1>Admin dashboard</h1><p className="muted">Manage BizManager businesses, subscriptions and payment activity.</p></div><Link className="secondary-button" href="/dashboard">Business dashboard</Link></div>
    <div className="dashboard-metrics">
      <article className="dashboard-metric dashboard-metric-primary"><span>Registered businesses</span><strong>{businessCount.count || 0}</strong><small>All workspaces</small></article>
      <article className="dashboard-metric"><span>Active subscriptions</span><strong>{active}</strong><small>Paid access currently valid</small></article>
      <article className="dashboard-metric"><span>Free trials</span><strong>{trialing}</strong><small>Trials currently valid</small></article>
      <article className="dashboard-metric"><span>Expired / suspended</span><strong>{expired}</strong><small>Access not currently valid</small></article>
      <article className="dashboard-metric"><span>Successful payment value</span><strong>{money(revenueKobo)}</strong><small>Latest {payments.length} payment records</small></article>
    </div>
    <section className="products-section" id="businesses">
      <div className="products-title-row"><div><h2>Business management</h2><p className="muted">Activate or extend access, suspend accounts, or permanently delete a workspace.</p></div></div>
      <div className="table-wrap"><table className="data-table admin-business-table"><thead><tr><th>Business</th><th>Registered</th><th>Subscription status</th><th>Access expires</th><th>Admin controls</th></tr></thead><tbody>
        {businesses.map((business) => { const sub = subscriptionByBusiness.get(business.id); const expiry = sub?.status === "trialing" ? sub.trial_ends_at : sub?.current_period_end; return <tr key={business.id}><td><strong>{business.name || "Unnamed business"}</strong><small className="admin-id">{business.id}</small></td><td>{date(business.created_at)}</td><td><span className="status-pill">{sub?.status || "no subscription"}</span></td><td>{date(expiry || null)}</td><td><AdminBusinessActions businessId={business.id} status={sub?.status || "unknown"}/></td></tr>; })}
        {!businesses.length && <tr><td colSpan={5}>No businesses found.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="products-section" id="subscriptions">
      <div className="products-title-row"><div><h2>Subscription records</h2><p className="muted">Trial and paid subscription dates are shown in Nigeria time.</p></div></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Business</th><th>Plan</th><th>Status</th><th>Trial started</th><th>Trial expires</th><th>Paid started</th><th>Paid expires</th></tr></thead><tbody>
        {subscriptions.map((item) => <tr key={item.id}><td>{businessNames.get(item.business_id) || "Business workspace"}</td><td>{item.plan_code === "business_plus" ? "₦15,000 / 30 days" : item.plan_code.replaceAll("_", " ")}</td><td><span className="status-pill">{item.status}</span></td><td>{date(item.trial_started_at)}</td><td>{date(item.trial_ends_at)}</td><td>{date(item.current_period_start)}</td><td>{date(item.current_period_end)}</td></tr>)}
        {!subscriptions.length && <tr><td colSpan={7}>No subscription records found.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="products-section" id="payments">
      <div className="products-title-row"><div><h2>Payment history</h2><p className="muted">Latest {payments.length} Paystack payment records.</p></div></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Business</th><th>Amount</th><th>Status</th><th>Reference</th><th>Paid / created</th></tr></thead><tbody>
        {payments.map((item) => <tr key={item.id}><td>{businessNames.get(item.business_id) || "Business workspace"}</td><td>{money(Number(item.amount_kobo || 0))}</td><td><span className="status-pill">{item.status}</span></td><td>{item.reference}</td><td>{date(item.paid_at || item.created_at)}</td></tr>)}
        {!payments.length && <tr><td colSpan={5}>No payment records found.</td></tr>}
      </tbody></table></div>
    </section>
    <p className="muted">Admin access is restricted to email addresses listed in the ADMIN_EMAILS environment variable. Deleting a business permanently removes its workspace records.</p>
  </section></main>;
}
