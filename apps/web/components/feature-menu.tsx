"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const items = [
  { href: "/dashboard", icon: "⌂", label: "Overview", detail: "Business dashboard" },
  { href: "/products", icon: "▦", label: "Products & inventory", detail: "Stock, prices and products" },
  { href: "/sales", icon: "₦", label: "Sales & checkout", detail: "Create and complete sales" },
  { href: "/invoices", icon: "▤", label: "Payment slips", detail: "Barcode slips and counter payments" },
  { href: "/transactions", icon: "⌕", label: "Transactions & receipts", detail: "Search sales and reprint receipts" },
  { href: "/customers", icon: "♙", label: "Customers & debts", detail: "Contacts and repayments" },
  { href: "/expenses", icon: "−", label: "Expenses", detail: "Business operating costs" },
  { href: "/reports", icon: "↗", label: "Financial reports", detail: "Sales, costs and profit" },
  { href: "/ai-assistant", icon: "✦", label: "AI business assistant", detail: "Ask questions about your business" },
  { href: "/product-analysis", icon: "◫", label: "Product analysis", detail: "Daily and monthly product performance" },
  { href: "/staff", icon: "♧", label: "Staff management", detail: "Team roles and invitations" },
  { href: "/subscription", icon: "₦", label: "Subscription & billing", detail: "Plans, payments and renewals" },
  { href: "/activity", icon: "◷", label: "Staff activity history", detail: "Track important workspace changes" },
  { href: "/settings/business", icon: "⚙", label: "Business settings", detail: "Profile and receipt preferences" },
];

export default function FeatureMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (["/login", "/setup", "/accept-invite", "/admin"].some((route) => pathname.startsWith(route))) return null;

  return (
    <>
      <button className="feature-menu-trigger" type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{open ? "×" : "☰"}</span><b>Menu</b>
      </button>
      {open && <button className="feature-menu-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <aside className={`feature-drawer ${open ? "is-open" : ""}`} aria-hidden={!open}>
        <div className="feature-drawer-head">
          <div className="feature-drawer-brand"><img src="/bizmanager-logo.png" alt="" width="42" height="42" style={{ objectFit: "contain", flexShrink: 0 }} /><span>BizManager<small>ERocore Technologies</small></span></div>
          <button type="button" className="feature-menu-close" aria-label="Close menu" onClick={() => setOpen(false)}>×</button>
        </div>
        <div className="feature-drawer-intro"><span className="eyebrow">WORKSPACE MENU</span><h2>Everything in one place</h2><p>Choose a tool to manage your business.</p></div>
        <nav className="feature-drawer-nav" aria-label="Business features">
          {items.map((item) => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={pathname === item.href ? "active" : ""}>
            <span className="feature-drawer-icon">{item.icon}</span><span className="feature-drawer-copy"><b>{item.label}</b><small>{item.detail}</small></span><span className="feature-drawer-arrow">›</span>
          </Link>)}
        </nav>
        <div className="feature-drawer-foot"><span className="live-indicator"><i /> Workspace tools</span><small>BizManager · Erocore Technologies</small></div>
      </aside>
    </>
  );
}
