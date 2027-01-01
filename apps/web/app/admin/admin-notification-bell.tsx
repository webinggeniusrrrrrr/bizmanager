"use client";
import { useCallback, useEffect, useState } from "react";

type Notification={id:string;event_type:string;title:string;message:string;created_at:string;read_at:string|null};
export default function AdminNotificationBell(){
 const [items,setItems]=useState<Notification[]>([]);
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{
  try{const r=await fetch("/api/admin/notifications",{cache:"no-store"});if(r.ok){const d=await r.json();setItems(d.notifications||[]);}}catch{}
 },[]);
 useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),25000);return()=>window.clearInterval(timer);},[refresh]);
 const unread=items.filter(x=>!x.read_at).length;
 async function markRead(id?:string){
  setBusy(true);
  try{const r=await fetch("/api/admin/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(id?{id}:{all:true})});if(r.ok) await refresh();}finally{setBusy(false);}
 }
 const ago=(v:string)=>{const mins=Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/60000));return mins<1?"Just now":mins<60?mins+"m ago":mins<1440?Math.floor(mins/60)+"h ago":Math.floor(mins/1440)+"d ago";};
 return <div className="admin-notification-wrap">
  <button type="button" className="admin-notification-button" aria-label={unread+" unread notifications"} aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span aria-hidden="true">♧</span>{unread>0&&<i>{unread>99?"99+":unread}</i>}
  </button>
  {open&&<><button className="admin-notification-dismiss" aria-label="Close notifications" onClick={()=>setOpen(false)}/><section className="admin-notification-panel">
   <header><div><b>Notifications</b><small>{unread} unread</small></div><button type="button" disabled={!unread||busy} onClick={()=>void markRead()}>Mark all read</button></header>
   <div className="admin-notification-list">{items.length?items.map(n=><button type="button" key={n.id} className={"admin-notification-item "+(!n.read_at?"unread":"")} onClick={()=>{if(!n.read_at)void markRead(n.id);}}>
    <span className={"admin-notification-dot "+n.event_type}/><span className="admin-notification-copy"><b>{n.title}</b><span>{n.message}</span><small>{ago(n.created_at)}</small></span>
   </button>):<p className="admin-notification-empty">You're all caught up. New platform activity will appear here.</p>}</div>
   <a href="/admin/alerts" onClick={()=>setOpen(false)}>View all alerts</a>
  </section></>}
 </div>;
}
