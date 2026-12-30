import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export default async function DashboardPage() {
  const supabase=await createClient();const {data:claimsData,error}=await supabase.auth.getClaims();const userId=claimsData?.claims?.sub;
  if(error||!userId)redirect("/login");
  const {data:memberships,error:membershipError}=await supabase.from("business_members").select("business_id, role").eq("user_id",userId).limit(1);
  if(membershipError)throw new Error("Unable to load your business workspace.");
  if(!memberships?.length)redirect("/setup");
  const {data:business,error:businessError}=await supabase.from("businesses").select("name, category, currency_code").eq("id",memberships[0].business_id).single();
  if(businessError||!business)throw new Error("Your business workspace could not be loaded.");
  async function signOut(){ "use server";const client=await createClient();await client.auth.signOut();redirect("/login"); }
  return <main className="workspace-page">
    <header className="workspace-header"><Link href="/" className="auth-brand"><span className="brand-mark">B</span><span>BizManager<small>ERocore Technologies</small></span></Link><form action={signOut}><button className="secondary-button">Sign out</button></form></header>
    <section className="workspace-welcome"><p className="eyebrow">BUSINESS WORKSPACE</p><h1>Welcome to {business.name}</h1><p className="muted">Your BizManager workspace is connected to the live database.</p>
      <div className="workspace-summary"><div><span>Business type</span><b>{business.category}</b></div><div><span>Currency</span><b>{business.currency_code}</b></div><div><span>Your role</span><b>{memberships[0].role}</b></div></div>
    </section><section className="workspace-next"><h2>Manage your business</h2><p>Your business workspace is connected. Start by adding products and recording your inventory.</p><div className="workspace-links"><Link href="/products" className="workspace-link"><span className="workspace-link-icon">▦</span><span><b>Products &amp; inventory</b><small>Add products, manage prices and update stock levels.</small></span><strong>→</strong></Link><Link href="/customers" className="workspace-link"><span className="workspace-link-icon">♙</span><span><b>Customers &amp; debts</b><small>Manage customer records and collect outstanding balances.</small></span><strong>→</strong></Link><Link href="/sales" className="workspace-link"><span className="workspace-link-icon">₦</span><span><b>Sales &amp; checkout</b><small>Record sales, accept payments and review transactions.</small></span><strong>→</strong></Link><Link href="/expenses" className="workspace-link"><span className="workspace-link-icon">−</span><span><b>Expenses</b><small>Record rent, supplies, bills and other business costs.</small></span><strong>→</strong></Link><Link href="/reports" className="workspace-link"><span className="workspace-link-icon">↗</span><span><b>Financial reports</b><small>Review sales, profit, expenses and receivables.</small></span><strong>→</strong></Link><Link href="/staff" className="workspace-link"><span className="workspace-link-icon">♙</span><span><b>Staff management</b><small>Review team members and control their access.</small></span><strong>→</strong></Link><Link href="/settings/business" className="workspace-link"><span className="workspace-link-icon">⚙</span><span><b>Business settings</b><small>Update your business profile, currency and receipt preferences.</small></span><strong>→</strong></Link></div><span className="live-indicator"><i/> Live database connection</span></section>
  </main>;
}
