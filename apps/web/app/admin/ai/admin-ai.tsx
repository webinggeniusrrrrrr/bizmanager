"use client";
import {FormEvent,useState} from "react";
const prompts=["Summarise the platform's subscription health.","What should I pay attention to in the payment records?","Give me a concise platform performance summary."];
export default function AdminAI(){
 const [message,setMessage]=useState("");
 const [answer,setAnswer]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent){event.preventDefault();if(!message.trim()||busy)return;setBusy(true);setError("");setAnswer("");try{const res=await fetch("/api/admin/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message})});const data=await res.json();if(!res.ok)throw new Error(data.error||"AI request failed.");setAnswer(data.answer||"No answer returned.");}catch(e){setError(e instanceof Error?e.message:"AI request failed.");}finally{setBusy(false);}}
 return <div className="admin-content"><div className="admin-heading"><div><p className="eyebrow">INTELLIGENT PLATFORM ASSISTANT</p><h1>Admin AI</h1><p className="muted">Ask questions about BizManager platform activity and get data-grounded summaries.</p></div></div><section className="admin-section"><h2>Ask the platform assistant</h2><p className="muted">The assistant can analyse the platform snapshot. It cannot change accounts, send messages or perform backups.</p><div className="admin-ai-suggestions">{prompts.map(p=><button key={p} type="button" onClick={()=>setMessage(p)}>{p}</button>)}</div><form className="admin-ai-form" onSubmit={submit}><input aria-label="Ask Admin AI" value={message} onChange={e=>setMessage(e.target.value)} placeholder="Ask about subscriptions, payments or registrations…" maxLength={1200}/><button className="primary-button" type="submit" disabled={busy||!message.trim()}>{busy?"Analysing…":"Ask AI"}</button></form>{error&&<p className="inventory-message error" role="alert">{error}</p>}{answer&&<div className="admin-ai-answer" aria-live="polite">{answer}</div>}</section></div>;
}
