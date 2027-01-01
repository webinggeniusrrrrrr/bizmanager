"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  ["Overview", "/admin", "▦"],
  ["Businesses", "/admin/businesses", "▣"],
  ["Subscriptions", "/admin/subscriptions", "◷"],
  ["Payments", "/admin/payments", "₦"],
];

export default function AdminShell({children}:{children:React.ReactNode}) {
  const pathname=usePathname();
  const [menuOpen,setMenuOpen]=useState(false);
  const login=pathname==="/admin/login";
  if(login) return <>{children}</>;
  const nav = <nav aria-label="Admin features">{links.map(([label,href,icon],i)=><Link key={label} href={href} onClick={()=>setMenuOpen(false)} className={(i===0&&pathname==="/admin")||(i>0&&pathname.startsWith(href.split("#")[0]))?"active":""}><span>{icon}</span>{label}</Link>)}</nav>;
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link href="/admin" className="admin-brand"><img src="/bizmanager-logo.png" alt="" width="38" height="38"/> <span>BizManager<small>ADMIN CONTROL</small></span></Link>
      <p className="admin-nav-label">ADMIN FEATURES</p>
      {nav}
      <div className="admin-sidebar-bottom"><Link href="/dashboard">← Business app</Link><form action="/api/admin/logout" method="post"><button type="submit">Sign out</button></form></div>
    </aside>
    {menuOpen&&<button className="admin-menu-backdrop" aria-label="Close admin menu" onClick={()=>setMenuOpen(false)}/>}
    <main className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu-toggle" type="button" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}>☰ <span>Admin menu</span></button>
        <div className="admin-topbar-title"><b>Platform administration</b><small>Manage the BizManager platform</small></div>
        <span className="admin-secure">● Secure admin session</span>
      </header>
      <div className={menuOpen?"admin-mobile-nav is-open":"admin-mobile-nav"}>{nav}<div className="admin-mobile-links"><Link href="/dashboard" onClick={()=>setMenuOpen(false)}>Business app</Link><form action="/api/admin/logout" method="post"><button type="submit">Sign out</button></form></div></div>
      {children}
    </main>
  </div>;
}