import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function AcceptInvitePage({searchParams}:{searchParams:Promise<{token?:string}>}) {
 const {token}=await searchParams;
 if(!token) return <main className="auth-page"><section className="auth-card"><h1>Invitation link missing</h1><p>This invitation link is incomplete.</p><Link href="/dashboard">Go to BizManager</Link></section></main>;
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub) redirect("/login?next="+encodeURIComponent("/accept-invite?token="+token));
 async function acceptInvitation(){
  "use server";
  const client=await createClient();
  const {data:auth}=await client.auth.getClaims();
  if(!auth?.claims?.sub) redirect("/login?next="+encodeURIComponent("/accept-invite?token="+token));
  const {error}=await client.rpc("accept_business_invitation",{p_token:token});
  if(error) throw new Error(error.message);
  redirect("/dashboard");
 }
 return <main className="auth-page"><section className="auth-card"><p className="eyebrow">BIZMANAGER TEAM</p><h1>Accept your invitation</h1><p className="muted">Confirm that you want to join this business workspace. Your account email must match the invited email address.</p><form action={acceptInvitation}><button className="primary-button">Accept invitation</button></form></section></main>;
}