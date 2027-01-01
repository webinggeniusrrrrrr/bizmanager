import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

type Section="alerts"|"analytics"|"health"|"settings"|"backup";
type Sub={id:string;business_id:string;plan_code:string;status:string;current_period_end:string|null;trial_ends_at:string|null;created_at:string};
type Pay={id:string;amount_kobo:number;currency:string;status:string;created_at:string;paid_at:string|null};
type Biz={id:string;name:string|null;created_at:string};

export default async function AdminToolsPage({section}:{section:Section}) {
 const supabase=await createClient();
 const {data:auth,error}=await supabase.auth.getClaims();
 const email=String(auth?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
 if(error||!auth?.claims?.sub) redirect("/admin/login");
 if(!email||!allowed.includes(email)) redirect("/dashboard");
 const admin=createSubscriptionAdmin();
 const [b,s,p,dbCheck]=await Promise.all([
  admin.from("businesses").select("id,name,created_at").order("created_at",{ascending:false}).limit(1000),
  admin.from("business_subscriptions").select("id,business_id,plan_code,status,current_period_end,trial_ends_at,created_at").order("created_at",{ascending:false}).limit(1000),
  admin.from("subscription_payments").select("id,amount_kobo,currency,status,created_at,paid_at").order("created_at",{ascending:false}).limit(1000),
  admin.from("businesses").select("id",{count:"exact",head:true})
 ]);
 const businesses=(b.data||[]) as Biz[],subs=(s.data||[]) as Sub[],payments=(p.data||[]) as Pay[];
 const names=new Map(businesses.map(x=>[x.id,x.name||"Unnamed business"]));
 const now=Date.now(),day=86400000;
 const expiring=subs.filter(x=>{const d=x.status==="trialing"?x.trial_ends_at:x.current_period_end;const t=d?new Date(d).getTime():NaN;return Number.isFinite(t)&&t>now&&t<=now+7*day;});
 const expired=subs.filter(x=>["expired","past_due","suspended","cancelled"].includes(x.status));
 const successful=payments.filter(x=>x.status==="success");
 const revenue=successful.reduce((n,x)=>n+Number(x.amount_kobo||0),0)/100;
 const money=(n:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format(n);
 const date=(v:string|null)=>v?new Date(v).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos",day:"numeric",month:"short",year:"numeric"}):"—";
 const monthStart=new Date(new Date().getFullYear(),new Date().getMonth(),1).getTime();
 const monthRevenue=successful.filter(x=>new Date(x.paid_at||x.created_at).getTime()>=monthStart).reduce((n,x)=>n+Number(x.amount_kobo||0),0)/100;
 const titles:Record<Section,[string,string]>={alerts:["Platform alerts","Items that may need administrator attention."],analytics:["Platform analytics","A snapshot of BizManager registrations, subscriptions and payments."],health:["System health monitor","Basic live checks for the connected platform services."],settings:["System settings","Platform configuration and operational information."],backup:["Database backup","Backup and recovery information for the BizManager database."]};
 const [title,description]=titles[section];
 return <div className="admin-content">
  <div className="admin-heading"><div><p className="eyebrow">PLATFORM CONTROL</p><h1>{title}</h1><p className="muted">{description}</p></div><Link className="secondary-button" href="/admin">Overview</Link></div>
  {section==="alerts"&&<><div className="admin-tools-grid"><article className="admin-tool-card"><h2>Expiring within 7 days</h2><div className="admin-tool-value">{expiring.length}</div><p>Active subscriptions or trials approaching their end date.</p></article><article className="admin-tool-card"><h2>Expired or suspended</h2><div className="admin-tool-value">{expired.length}</div><p>Accounts that may need review or follow-up.</p></article></div><section className="admin-section"><div className="admin-section-heading"><div><h2>Needs attention</h2><p>Upcoming subscription deadlines.</p></div><span>{expiring.length} alerts</span></div><div className="table-wrap"><table className="data-table admin-tool-table"><thead><tr><th>Business</th><th>Type</th><th>Status</th><th>Expires</th></tr></thead><tbody>{expiring.map(x=><tr key={x.id}><td>{names.get(x.business_id)||"Business workspace"}</td><td>{x.status==="trialing"?"Free trial":"Paid plan"}</td><td><span className="admin-tool-status warn">{x.status}</span></td><td>{date(x.status==="trialing"?x.trial_ends_at:x.current_period_end)}</td></tr>)}{!expiring.length&&<tr><td colSpan={4}>No upcoming expirations in the next seven days.</td></tr>}</tbody></table></div></section></>}
  {section==="analytics"&&<><div className="admin-tools-grid"><article className="admin-tool-card"><h2>Registered businesses</h2><div className="admin-tool-value">{businessCount.count??businesses.length}</div><p>Total workspaces in the database.</p></article><article className="admin-tool-card"><h2>Subscriptions</h2><div className="admin-tool-value">{subs.length}</div><p>All recorded subscription rows.</p></article><article className="admin-tool-card"><h2>Successful payment value</h2><div className="admin-tool-value">{money(revenue)}</div><p>Across the latest 1,000 payment records.</p></article><article className="admin-tool-card"><h2>This month</h2><div className="admin-tool-value">{money(monthRevenue)}</div><p>Successful payments recorded this month.</p></article></div><section className="admin-section"><h2>Subscription breakdown</h2><div className="admin-tool-list">{["active","trialing","expired","past_due","suspended","cancelled"].map(status=><div key={status}><span>{status.replace("_"," ")}</span><b>{subs.filter(x=>x.status===status).length}</b></div>)}</div><p className="admin-tool-note">Figures reflect the latest 1,000 records fetched for this report; use the payment centre for transaction-level review.</p></section></>}
  {section==="health"&&<div className="admin-tools-grid"><article className="admin-tool-card"><h2>Supabase database</h2><div className="admin-tool-value">{dbCheck.error?"Issue":"Connected"}</div><p>{dbCheck.error?"The database check failed. Check project connectivity and credentials.":"A live read-only query completed successfully."}</p><span className={"admin-tool-status "+(dbCheck.error?"bad":"")}>{dbCheck.error?"Needs attention":"Operational"}</span></article><article className="admin-tool-card"><h2>Admin data services</h2><div className="admin-tool-value">{b.error||s.error||p.error?"Partial issue":"Responding"}</div><p>Businesses, subscriptions and payment records were queried.</p><span className={"admin-tool-status "+(b.error||s.error||p.error?"bad":"")}>{b.error||s.error||p.error?"Check required":"Operational"}</span></article><article className="admin-tool-card"><h2>AI provider</h2><div className="admin-tool-value">{process.env.OPENROUTER_API_KEY?"Configured":"Not configured"}</div><p>Checks whether an OpenRouter server key is present without exposing it.</p><span className={"admin-tool-status "+(process.env.OPENROUTER_API_KEY?"":"warn")}>{process.env.OPENROUTER_API_KEY?"Configured":"Setup required"}</span></article></div>}
  {section==="settings"&&<><section className="admin-section"><h2>Platform configuration</h2><div className="admin-tool-list"><div><span>Application</span><b>BizManager</b></div><div><span>Environment</span><b>{process.env.VERCEL_ENV||"Unknown"}</b></div><div><span>Admin allowlist</span><b>{allowed.length} approved email(s)</b></div><div><span>Payment currency</span><b>NGN</b></div><div><span>Subscription plan</span><b>Business Plus</b></div></div><p className="admin-tool-note admin-tool-warning">Sensitive environment variables and access credentials are intentionally not displayed or editable here.</p></section></>}
  {section==="backup"&&<><section className="admin-section"><h2>Database backup management</h2><p className="muted">Database backups are managed by Supabase, not directly by this application.</p><div className="admin-tool-list"><div><span>Database provider</span><b>Supabase</b></div><div><span>Project reference</span><b>rvtltwfczyjqkazharuu</b></div><div><span>Backup control</span><b>Supabase dashboard</b></div></div><a className="admin-tool-link" href="https://supabase.com/dashboard/project/rvtltwfczyjqkazharuu/database/backups" target="_blank" rel="noreferrer">Open Supabase database backups ↗</a><p className="admin-tool-note admin-tool-warning">This page does not create, download or restore backups. Use the Supabase backup console and verify the project's backup retention and recovery options there.</p></section></>}
 </div>;
}
