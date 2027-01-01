import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";
import AdminBusinessActions from "./admin-business-actions";

type Business={id:string;name:string|null;created_at:string};
type Subscription={id:string;business_id:string;plan_code:string;status:string;current_period_start:string|null;current_period_end:string|null;trial_started_at:string|null;trial_ends_at:string|null;created_at:string};
type Payment={id:string;business_id:string;amount_kobo:number;currency:string;status:string;reference:string;paid_at:string|null;created_at:string};
type Section="businesses"|"subscriptions"|"payments";

export default async function AdminDataPage({section}:{section:Section}) {
 const supabase=await createClient();
 const {data:auth,error}=await supabase.auth.getClaims();
 const email=String(auth?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
 if(error||!auth?.claims?.sub) redirect("/admin/login");
 if(!email||!allowed.includes(email)) redirect("/dashboard");
 const admin=createSubscriptionAdmin();
 const [b,s,p]=await Promise.all([
  admin.from("businesses").select("id,name,created_at").order("created_at",{ascending:false}).limit(500),
  admin.from("business_subscriptions").select("id,business_id,plan_code,status,current_period_start,current_period_end,trial_started_at,trial_ends_at,created_at").order("created_at",{ascending:false}).limit(500),
  admin.from("subscription_payments").select("id,business_id,amount_kobo,currency,status,reference,paid_at,created_at").order("created_at",{ascending:false}).limit(500)
 ]);
 if(b.error||s.error||p.error) throw new Error("Admin records could not be loaded.");
 const businesses=(b.data||[]) as Business[], subscriptions=(s.data||[]) as Subscription[], payments=(p.data||[]) as Payment[];
 const names=new Map(businesses.map(x=>[x.id,x.name||"Unnamed business"]));
 const byBusiness=new Map(subscriptions.map(x=>[x.business_id,x]));
 const date=(v:string|null)=>v?new Date(v).toLocaleString("en-NG",{timeZone:"Africa/Lagos",day:"numeric",month:"short",year:"numeric"}):"—";
 const money=(k:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(k/100);
 const titles={businesses:["Business management","Manage registered workspaces and control their access."],subscriptions:["Subscription management","Review plan status, trials and access renewal dates."],payments:["Payment records","Review successful and unsuccessful subscription payments."]} as const;
 return <div className="admin-content">
  <div className="admin-heading"><div><p className="eyebrow">ADMIN CONTROL</p><h1>{titles[section][0]}</h1><p className="muted">{titles[section][1]}</p></div><Link className="secondary-button" href="/admin">Back to overview</Link></div>
  <section className="admin-section">
   <div className="admin-section-heading"><div><h2>{titles[section][0]}</h2><p>Latest records from the platform.</p></div><span>{section==="businesses"?businesses.length:section==="subscriptions"?subscriptions.length:payments.length} records</span></div>
   {section==="businesses"&&<div className="table-wrap"><table className="data-table admin-business-table"><thead><tr><th>Business</th><th>Registered</th><th>Status</th><th>Access expires</th><th>Actions</th></tr></thead><tbody>{businesses.map(x=>{const sub=byBusiness.get(x.id);return <tr key={x.id}><td><strong>{x.name||"Unnamed business"}</strong><small className="admin-id">{x.id}</small></td><td>{date(x.created_at)}</td><td><span className="status-pill">{sub?.status||"no subscription"}</span></td><td>{date(sub?.status==="trialing"?sub.trial_ends_at:sub?.current_period_end||null)}</td><td><AdminBusinessActions businessId={x.id} status={sub?.status||"unknown"}/></td></tr>})}{!businesses.length&&<tr><td colSpan={5}>No businesses found.</td></tr>}</tbody></table></div>}
   {section==="subscriptions"&&<div className="table-wrap"><table className="data-table admin-business-table"><thead><tr><th>Business</th><th>Plan</th><th>Status</th><th>Trial expires</th><th>Paid expires</th><th>Controls</th></tr></thead><tbody>{subscriptions.map(x=><tr key={x.id}><td>{names.get(x.business_id)||"Business workspace"}</td><td>{x.plan_code==="business_plus"?"₦15,000 / 30 days":x.plan_code.replaceAll("_"," ")}</td><td><span className="status-pill">{x.status}</span></td><td>{date(x.trial_ends_at)}</td><td>{date(x.current_period_end)}</td><td><AdminBusinessActions businessId={x.business_id} status={x.status}/></td></tr>)}{!subscriptions.length&&<tr><td colSpan={6}>No subscription records found.</td></tr>}</tbody></table></div>}
   {section==="payments"&&<div className="table-wrap"><table className="data-table"><thead><tr><th>Business</th><th>Amount</th><th>Status</th><th>Reference</th><th>Paid / created</th></tr></thead><tbody>{payments.map(x=><tr key={x.id}><td>{names.get(x.business_id)||"Business workspace"}</td><td>{money(Number(x.amount_kobo||0))}</td><td><span className="status-pill">{x.status}</span></td><td>{x.reference}</td><td>{date(x.paid_at||x.created_at)}</td></tr>)}{!payments.length&&<tr><td colSpan={5}>No payment records found.</td></tr>}</tbody></table></div>}
  </section>
 </div>;
}