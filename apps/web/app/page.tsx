"use client";

import { useState } from "react";

const transactions = [
  { name: "Walk-in sale", detail: "Today · Cash", amount: 18500, type: "sale" },
  { name: "Transport", detail: "Today · Expense", amount: 3500, type: "expense" },
  { name: "Customer payment", detail: "Yesterday · Transfer", amount: 12000, type: "sale" },
  { name: "Shop supplies", detail: "Yesterday · Expense", amount: 6200, type: "expense" },
];

const nav = ["Overview", "Sales", "Products & stock", "Expenses", "Customers", "Reports"];

function money(value: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(value);
}

export default function Home() {
  const [active, setActive] = useState("Overview");
  const [period, setPeriod] = useState("This week");

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">B</span><span>BizManager<small>ERocore technologies</small></span></div>
        <div className="workspace"><span className="workspace-icon">S</span><span><b>Sample Store</b><small>Business workspace</small></span><span className="chevron">⌄</span></div>
        <p className="nav-label">WORKSPACE</p>
        <nav>{nav.map((item, index) => <button key={item} onClick={() => setActive(item)} className={active === item ? "nav-item active" : "nav-item"}><span className="nav-icon">{["⌂", "↗", "▦", "−", "♙", "▥"][index]}</span>{item}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><b>Need a hand?</b><p>Visit the help centre for tips on managing your business.</p><button onClick={() => alert("Help centre will be available in a future release.")}>Get help ↗</button></div><div className="profile"><div className="avatar">O</div><span><b>Business owner</b><small>Owner account</small></span><span className="chevron">•••</span></div></div>
      </aside>

      <section className="main-panel">
        <header className="topbar"><div className="mobile-brand">BizManager</div><div className="breadcrumb">Workspace <span>/</span> {active}</div><div className="top-actions"><span className="status"><i /> Demo workspace</span><button className="icon-button" aria-label="Notifications" onClick={() => alert("Notifications will be available after account setup.")}>♧</button><div className="avatar">O</div></div></header>
        <div className="content">
          <div className="page-heading"><div><p className="eyebrow">MONDAY, 30 DECEMBER 2026</p><h1>{active === "Overview" ? "Good afternoon" : active}</h1><p className="muted">{active === "Overview" ? "Here's what's happening with your business today." : "Explore your business activity and records."}</p></div><div className="heading-actions"><select value={period} onChange={e => setPeriod(e.target.value)} aria-label="Report period"><option>This week</option><option>This month</option><option>This year</option></select><button className="primary-button" onClick={() => alert("Sales entry will be enabled when the database is connected.")}>＋ Record a sale</button></div></div>

          {active === "Overview" ? <>
            <div className="metric-grid">
              <article className="metric-card"><div className="metric-top"><span>Total sales</span><span className="metric-icon green">↗</span></div><strong>{money(485000)}</strong><small className="positive">↑ 8.4% <span>vs previous period</span></small><div className="sparkline"><i style={{height:"35%"}}/><i style={{height:"55%"}}/><i style={{height:"42%"}}/><i style={{height:"70%"}}/><i style={{height:"58%"}}/><i style={{height:"88%"}}/><i style={{height:"75%"}}/></div></article>
              <article className="metric-card"><div className="metric-top"><span>Expenses</span><span className="metric-icon amber">−</span></div><strong>{money(126500)}</strong><small className="muted">Recorded operating expenses</small><div className="mini-line"><span style={{width:"62%"}}/></div></article>
              <article className="metric-card"><div className="metric-top"><span>Estimated profit</span><span className="metric-icon blue">◈</span></div><strong>{money(214000)}</strong><small className="positive">Based on demo records</small><div className="mini-line blue-line"><span style={{width:"72%"}}/></div></article>
              <article className="metric-card"><div className="metric-top"><span>Outstanding debts</span><span className="metric-icon rose">◷</span></div><strong>{money(67500)}</strong><small className="muted">Awaiting customer payment</small><div className="mini-line rose-line"><span style={{width:"38%"}}/></div></article>
            </div>
            <div className="section-grid"><article className="panel chart-panel"><div className="panel-heading"><div><h2>Sales overview</h2><p className="muted">A snapshot of your sales performance</p></div><span className="tag">{period}</span></div><div className="chart"><div className="y-labels"><span>₦200k</span><span>₦150k</span><span>₦100k</span><span>₦50k</span><span>₦0</span></div><div className="chart-area"><div className="grid-lines"><i/><i/><i/><i/><i/></div><div className="bars">{[42,66,51,82,61,93,73].map((h,i)=><div className="bar-column" key={i}><span className="bar" style={{height:h+"%"}}/><small>{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]}</small></div>)}</div></div></div></article>
              <article className="panel stock-panel"><div className="panel-heading"><div><h2>Stock watch</h2><p className="muted">Products that need attention</p></div><span className="warning-count">3 low</span></div>{[["Bottled water","4 units left"],["Cooking oil","2 units left"],["Rice · 5kg","3 units left"]].map(([name,qty])=><div className="stock-row" key={name}><span className="product-dot">{name.charAt(0)}</span><span><b>{name}</b><small>{qty}</small></span><span className="low-label">Low stock</span></div>)}<button className="text-button" onClick={() => setActive("Products & stock")}>View inventory →</button></article></div>
            <article className="panel transactions"><div className="panel-heading"><div><h2>Recent transactions</h2><p className="muted">Your latest business activity</p></div><button className="text-button" onClick={() => setActive("Sales")}>View all →</button></div><div className="table-wrap"><table><thead><tr><th>DESCRIPTION</th><th>DETAILS</th><th>TYPE</th><th className="right">AMOUNT</th></tr></thead><tbody>{transactions.map((t,i)=><tr key={i}><td><b>{t.name}</b></td><td className="muted">{t.detail}</td><td><span className={t.type === "sale" ? "type-sale" : "type-expense"}>{t.type === "sale" ? "Sale" : "Expense"}</span></td><td className={"right amount "+(t.type === "sale" ? "positive" : "")}>{t.type === "sale" ? "+" : "−"}{money(t.amount)}</td></tr>)}</tbody></table></div></article>
            <p className="demo-note">Demo workspace · Figures shown are illustrative sample data, not real business records.</p>
          </> : <article className="panel placeholder-panel"><div className="placeholder-icon">✦</div><h2>{active}</h2><p className="muted">This module is included in the BizManager MVP plan. Its working forms, database connections and permissions will be implemented in the next development milestones.</p><button className="primary-button" onClick={() => setActive("Overview")}>Back to overview</button></article>}
          <footer>© 2026 Erocore Technologies <span>BizManager · Business management made simple</span></footer>
        </div>
      </section>
    </main>
  );
}
