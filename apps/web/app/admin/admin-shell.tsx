"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import AdminNotificationBell from "./admin-notification-bell";

const links = [
  ["Overview", "/admin", "⌂"],
  ["Businesses", "/admin/businesses", "▣"],
  ["Subscriptions", "/admin/subscriptions", "◷"],
  ["Payments", "/admin/payments", "₦"],
  ["Alerts", "/admin/alerts", "♢"],
  ["Business messages", "/admin/messages", "✉"],
  ["Analytics", "/admin/analytics", "▥"],
  ["System health", "/admin/health", "♥"],
  ["Admin AI", "/admin/ai", "✧"],
  ["System settings", "/admin/settings", "⚙"],
  ["Database backup", "/admin/backup", "▤"],
];

export default function AdminShell({children}:{children:React.ReactNode}) {
  const pathname=usePathname();
  const [menuOpen,setMenuOpen]=useState(false);
  const login=pathname==="/admin/login";
  if(login) return <>{children}</>;
  const nav = <nav aria-label="Admin features">{links.map(([label,href,icon])=><Link key={label} href={href} onClick={()=>setMenuOpen(false)} className={(href==="/admin"?pathname==="/admin":pathname.startsWith(href))?"active":""}><span aria-hidden="true">{icon}</span>{label}</Link>)}</nav>;
  return <div className="admin-shell">
    {menuOpen&&<button className="admin-drawer-backdrop" aria-label="Close admin menu" onClick={()=>setMenuOpen(false)}/>}
    <aside id="admin-drawer" className={menuOpen?"admin-sidebar is-open":"admin-sidebar"} aria-hidden={!menuOpen}>
      <Link href="/admin" onClick={()=>setMenuOpen(false)} className="admin-brand"><img src="/bizmanager-logo.png" alt="" width="38" height="38"/> <span>BizManager<small>ADMIN CONTROL</small></span></Link>
      <div className="admin-drawer-heading"><span>PLATFORM CONTROL</span><button type="button" onClick={()=>setMenuOpen(false)} aria-label="Close menu">×</button></div>
      {nav}
      <div className="admin-sidebar-bottom"><Link href="/dashboard" onClick={()=>setMenuOpen(false)}>↗ Business app</Link><form action="/api/admin/logout" method="post"><button type="submit">Sign out</button></form></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="admin-drawer" onClick={()=>setMenuOpen(!menuOpen)}><span className="admin-hamburger">☰</span><span>Menu</span></button>
        <div className="admin-topbar-title"><b>Platform administration</b><small>Manage the BizManager platform</small></div>
        <div className="admin-topbar-actions"><AdminNotificationBell/><span className="admin-secure">● Secure admin session</span></div>
      </header>
      {children}
    </main>
  </div>;
}
