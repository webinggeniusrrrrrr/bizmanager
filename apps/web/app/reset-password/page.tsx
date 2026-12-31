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
  <Link href="/login" className="auth-brand"><span className="brand-mark">B</span><span>BizManager<small>BY EROCORE TECHNOLOGIES</small></span></Link>
  <p className="eyebrow">SECURE ACCOUNT ACCESS</p><h1>Set a new password</h1>
  <p className="muted">Choose a new password for your BizManager account.</p>
  <form className="auth-form" onSubmit={submit}>
   <label htmlFor="password">New password</label><div className="password-field"><input id="password" type={show?"text":"password"} autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" onClick={()=>setShow(!show)} aria-label={show?"Hide password":"Show password"}>{show?"Hide":"Show"}</button></div>
   <label htmlFor="confirm">Confirm new password</label><input id="confirm" type={show?"text":"password"} autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Enter password again"/>
   {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
   <button className="primary-button auth-submit" disabled={busy}>{busy?"Updating…":"Update password"}</button>
  </form>
  <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
 </section></main>;
}
