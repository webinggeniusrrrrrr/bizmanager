"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminShell({children}:{children:React.ReactNode}) {
  const pathname=usePathname();
  const login=pathname==="/admin/login";
  if(login) return <>{children}</>;
  const links=[["Overview","/admin"],["Businesses","/admin#businesses"],["Subscriptions","/admin#subscriptions"],["Payments","/admin#payments"]];
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link href="/admin" className="admin-brand"><img src="/bizmanager-logo.png" alt="" width="38" height="38"/> <span>BizManager<small>ADMIN CONTROL</small></span></Link>
      <p className="admin-nav-label">WORKSPACE</p>
      <nav>{links.map(([label,href],i)=><Link key={label} href={href} className={i===0&&pathname==="/admin"?"active":""}><span>{["▦","▣","◷","₦"][i]}</span>{label}</Link>)}</nav>
      <div className="admin-sidebar-bottom"><Link href="/dashboard">← Business app</Link><form action="/api/admin/logout" method="post"><button type="submit">Sign out</button></form></div>
    </aside>
    <main className="admin-main"><header className="admin-topbar"><div><b>Platform administration</b><small>Manage the BizManager platform</small></div><span className="admin-secure">● Secure admin session</span></header>{children}</main>
  </div>;
}