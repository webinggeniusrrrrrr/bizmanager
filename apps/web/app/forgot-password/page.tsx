"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage(){
 const [email,setEmail]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setMessage("");
  try{
   const supabase=createClient();
   const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+"/reset-password"});
   if(error)throw error;
   setMessage("If an account exists for this email, a password reset link will be sent. Check your inbox.");
  }catch(err){setError(err instanceof Error?err.message:"Unable to request a password reset.");}
  finally{setBusy(false);}
 }
 return <main className="auth-shell"><section className="auth-card">
  <Link href="/login" className="auth-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="40" height="40" /><span>BizManager<small>BY EROCORE TECHNOLOGIES</small></span></Link>
  <p className="eyebrow">ACCOUNT RECOVERY</p><h1>Forgot password?</h1>
  <p className="muted">Enter the email address linked to your BizManager account and we’ll send a secure reset link.</p>
  <form className="auth-form" onSubmit={submit}>
   <label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
   {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
   <button className="primary-button auth-submit" disabled={busy}>{busy?"Sending…":"Send reset link"}</button>
  </form>
  <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
 </section></main>;
}
