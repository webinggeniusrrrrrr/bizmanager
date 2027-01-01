"use client";
import { useEffect,useState } from "react";
type Business={id:string;name:string};type Message={id:string;business_id:string;title:string;message:string;created_at:string};
export default function BusinessMessages({businesses}:{businesses:Business[]}){
 const [recipient,setRecipient]=useState("all"),[title,setTitle]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[history,setHistory]=useState<Message[]>([]);
 async function load(){try{const r=await fetch("/api/admin/business-notifications",{cache:"no-store"});if(r.ok){const d=await r.json();setHistory(d.messages||[]);}}catch{}}
 useEffect(()=>{void load();},[]);
 async function send(e:React.FormEvent){e.preventDefault();setBusy(true);setStatus("");try{const r=await fetch("/api/admin/business-notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessId:recipient,title,message})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to send.");setStatus(`Notification sent to ${d.sent} business(es).`);setTitle("");setMessage("");await load();}catch(err){setStatus(err instanceof Error?err.message:"Unable to send notification.");}finally{setBusy(false);}}
 return <section className="admin-content business-message-content">
  <div className="admin-heading"><div><p className="eyebrow">BUSINESS COMMUNICATION</p><h1>Business messages</h1><p className="muted">Send announcements and updates directly to business dashboards.</p></div></div>
  <form className="business-message-form" onSubmit={send}>
   <label>Send to<select value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="all">All businesses</option>{businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
   <label>Notification title<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Important account update"/></label>
   <label>Message<textarea required maxLength={2000} rows={5} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Write the message your business users will see."/></label>
   {status&&<p className="business-message-status" role="status">{status}</p>}
   <button className="primary-button" disabled={busy||!businesses.length}>{busy?"Sending…":"Send notification"}</button>
  </form>
  <section className="admin-section"><div className="admin-section-heading"><div><h2>Recently sent</h2><p>Latest messages sent to business dashboards</p></div></div>
   {history.length?<div className="business-message-history">{history.map(x=><article key={x.id}><div><b>{x.title}</b><small>{businesses.find(b=>b.id===x.business_id)?.name||"Business"} · {new Date(x.created_at).toLocaleString()}</small></div><p>{x.message}</p></article>)}</div>:<p className="business-message-empty">No messages sent yet.</p>}
  </section>
 </section>;
}
