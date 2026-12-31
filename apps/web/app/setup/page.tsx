"use client";
import { FormEvent,useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function SetupPage() {
  const router=useRouter(); const [name,setName]=useState(""); const [category,setCategory]=useState("general");
  const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  useEffect(()=>{const supabase=createClient();supabase.auth.getClaims().then(({data,error})=>{if(error||!data?.claims)router.replace("/login");});},[router]);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");
    try {
      const supabase=createClient();const {data,error:authError}=await supabase.auth.getClaims();const userId=data?.claims?.sub;
      if(authError||!userId)throw new Error("Your session expired. Please sign in again.");
      const {error:insertError}=await supabase.from("businesses").insert({name:name.trim(),category,currency_code:"NGN",timezone:"Africa/Lagos",created_by:userId});
      if(insertError)throw insertError;router.replace("/dashboard");router.refresh();
    } catch(err){setError(err instanceof Error?err.message:"Unable to create your business.");}
    finally{setBusy(false);}
  }
  return <main className="auth-shell"><section className="auth-card">
    <div className="auth-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="40" height="40" /><span>BizManager<small>BUSINESS SETUP</small></span></div>
    <p className="eyebrow">LET'S GET STARTED</p><h1>Set up your business</h1><p className="muted">Add your business details. You can update them later.</p>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="business-name">Business name</label><input id="business-name" required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Sunrise Stores"/>
      <label htmlFor="category">Business type</label><select id="category" value={category} onChange={e=>setCategory(e.target.value)}>
        <option value="general">General business</option><option value="retail">Retail / shop</option><option value="salon">Salon / barbershop</option><option value="restaurant">Restaurant / food</option><option value="fashion">Fashion / boutique</option><option value="services">Professional services</option><option value="other">Other</option>
      </select>
      {error&&<p className="form-error" role="alert">{error}</p>}<button className="primary-button auth-submit" disabled={busy}>{busy?"Creating workspace…":"Create business workspace"}</button>
    </form>
  </section></main>;
}
