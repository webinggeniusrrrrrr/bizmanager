"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
export default function LoginPage() {
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [error,setError]=useState("");
  function getDestination() {
    const requested=new URLSearchParams(window.location.search).get("next");
    return requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/dashboard";
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setError("");
    try {
      const supabase=createClient();
      const destination=getDestination();
      const result=mode==="signin"
        ? await supabase.auth.signInWithPassword({email:email.trim(),password})
        : await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin+"/auth/callback?next="+encodeURIComponent(destination)}});
      if(result.error) throw result.error;
      if(mode==="signup"&&!result.data.session) setMessage("Account created. Confirm your email using the link sent to you, then return to your invitation link and sign in.");
      else window.location.assign(destination);
    } catch(err) { setError(err instanceof Error?err.message:"Unable to continue. Please try again."); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell"><section className="auth-card">
    <Link href="/" className="auth-brand"><img src="/bizmanager-logo.png" alt="" width="48" height="48" style={{ objectFit: "contain", flexShrink: 0 }} /><span>BizManager<small>BY EROCORE TECHNOLOGIES</small></span></Link>
    <p className="eyebrow">YOUR BUSINESS, IN CONTROL</p><h1>{mode==="signin"?"Welcome back":"Create your account"}</h1>
    <p className="muted">{mode==="signin"?"Sign in to continue to your business workspace.":"Start managing your business with BizManager."}</p>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
      <label htmlFor="password">Password</label><div className="password-field"><input id="password" type={showPassword?"text":"password"} autoComplete={mode==="signin"?"current-password":"new-password"} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)}><svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{showPassword?<><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.7 4.5 9.5 6-.3.6-1.1 1.7-2.4 2.8"/><path d="M6.2 6.2C4.1 7.5 2.8 9.5 2.5 11c.8 1.5 4.3 6 9.5 6 1.1 0 2.1-.2 3-.6"/></>:<><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/></>}</svg></button></div>{mode==="signin"&&<div className="auth-forgot"><Link href="/forgot-password">Forgot password?</Link></div>}
      {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
      <button className="primary-button auth-submit" disabled={busy}>{busy?"Please wait…":mode==="signin"?"Sign in":"Create account"}</button>
    </form>
    <p className="auth-switch">{mode==="signin"?"New to BizManager?":"Already have an account?"} <button onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setMessage("");}}>{mode==="signin"?"Create an account":"Sign in"}</button></p>
    <p className="auth-foot">Keep your sign-in details private and secure.</p>
  </section></main>;
}
