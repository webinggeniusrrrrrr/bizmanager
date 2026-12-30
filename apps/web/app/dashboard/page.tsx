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
    </section><section className="workspace-next"><h2>Your workspace is ready</h2><p>Account sign-in and business onboarding are connected. The next milestone is implementing live products, sales, inventory and expense workflows.</p><span className="live-indicator"><i/> Live database connection</span></section>
  </main>;
}
