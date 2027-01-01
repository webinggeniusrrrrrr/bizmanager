"use client";
import { useCallback,useEffect,useState } from "react";
type Notice={id:string;title:string;message:string;created_at:string;read_at:string|null};
export default function BusinessNotificationBell(){
 const [items,setItems]=useState<Notice[]>([]); const [open,setOpen]=useState(false); const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{const r=await fetch("/api/business/notifications",{cache:"no-store"});if(r.ok){const d=await r.json();setItems(d.notifications||[]);}}catch{}},[]);
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),25000);return()=>window.clearInterval(timer);},[load]);
 const mark=async(id?:string)=>{setBusy(true);try{const r=await fetch("/api/business/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(id?{id}:{all:true})});if(r.ok)await load();}finally{setBusy(false);}};
 const unread=items.filter(x=>!x.read_at).length;
 return <div className="business-notification-wrap">
  <button type="button" className="business-notification-button" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>♧{unread>0&&<i>{unread>99?"99+":unread}</i>}</button>
  {open&&<><button className="business-notification-dismiss" aria-label="Close notifications" onClick={()=>setOpen(false)}/><section className="business-notification-panel">
   <header><div><b>Notifications</b><small>{unread} unread</small></div><button disabled={!unread||busy} onClick={()=>void mark()}>Mark all read</button></header>
   <div className="business-notification-list">{items.length?items.map(n=><button key={n.id} className={n.read_at?"business-notification-item":"business-notification-item unread"} onClick={()=>{if(!n.read_at)void mark(n.id);}}>
    <span className="business-notification-dot"/><span className="business-notification-copy"><b>{n.title}</b><span>{n.message}</span><small>{new Date(n.created_at).toLocaleString()}</small></span>
   </button>):<p className="business-notification-empty">No notifications yet. Messages from BizManager will appear here.</p>}</div>
  </section></>}
 </div>;
}
