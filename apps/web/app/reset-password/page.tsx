"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage(){
 const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const [show,setShow]=useState(false);
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError("");setMessage("");
  if(password.length<8){setError("Use at least 8 characters for your new password.");return;}
  if(password!==confirm){setError("The passwords do not match.");return;}
  setBusy(true);
  try{const supabase=createClient();const {error}=await supabase.auth.updateUser({password});if(error)throw error;setMessage("Your password has been updated. You can now sign in with your new password.");}
  catch(err){setError(err instanceof Error?err.message:"The reset link may have expired. Request a new one.");}
  finally{setBusy(false);}
 }
 return <main className="auth-shell"><section className="auth-card">
  <Link href="/login" className="auth-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="40" height="40" /><span>BizManager<small>BY EROCORE TECHNOLOGIES</small></span></Link>
  <p className="eyebrow">SECURE ACCOUNT ACCESS</p><h1>Set a new password</h1>
  <p className="muted">Choose a new password for your BizManager account.</p>
  <form className="auth-form" onSubmit={submit}>
   <label htmlFor="password">New password</label><div className="password-field"><input id="password" type={show?"text":"password"} autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" onClick={()=>setShow(!show)} aria-label={show?"Hide password":"Show password"}><svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{show?<><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.7 4.5 9.5 6-.3.6-1.1 1.7-2.4 2.8"/><path d="M6.2 6.2C4.1 7.5 2.8 9.5 2.5 11c.8 1.5 4.3 6 9.5 6 1.1 0 2.1-.2 3-.6"/></>:<><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/></>}</svg></button></div>
   <label htmlFor="confirm">Confirm new password</label><input id="confirm" type={show?"text":"password"} autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Enter password again"/>
   {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
   <button className="primary-button auth-submit" disabled={busy}>{busy?"Updating…":"Update password"}</button>
  </form>
  <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
 </section></main>;
}
