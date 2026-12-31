import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getNgnExchangeRate } from "@/lib/currency";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (error || !userId) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("business_members").select("business_id, role").eq("user_id", userId).limit(1);
  if (membershipError) throw new Error("Unable to load your business workspace.");
  if (!memberships?.length) redirect("/setup");

  const membership = memberships[0];
  const businessId = membership.business_id as string;
  const role = membership.role as string;
  const { data: business, error: businessError } = await supabase
    .from("businesses").select("name, category, currency_code").eq("id", businessId).single();
  if (businessError || !business) throw new Error("Your business workspace could not be loaded.");

  const exchangeRate = await getNgnExchangeRate(business.currency_code || "NGN");
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value || String(now.getFullYear());
  const month = parts.find((p) => p.type === "month")?.value || String(now.getMonth() + 1).padStart(2, "0");
  const monthStart = year + "-" + month + "-01";
  const startIso = new Date(monthStart + "T00:00:00+01:00").toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit" }).format(now);
  const todayStart = new Date(today + "T00:00:00+01:00").toISOString();
  const tomorrowDate = new Date(new Date(today + "T12:00:00+01:00").getTime() + 86400000);
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit" }).format(tomorrowDate);
  const tomorrowStart = new Date(tomorrow + "T00:00:00+01:00").toISOString();
  const canViewExpenses = ["owner", "manager"].includes(role);

  const [salesResult, productsResult, customersResult, debtsResult, expensesResult, todaySalesResult, todayExpensesResult] = await Promise.all([
    supabase.from("sales").select("id, receipt_number, total, status, sold_at, payment_method").eq("business_id", businessId).order("sold_at", { ascending: false }).limit(8),
    supabase.from("products").select("id, name, stock_quantity, low_stock_threshold, is_active").eq("business_id", businessId).eq("is_active", true),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("customer_debts").select("balance").eq("business_id", businessId).in("status", ["open", "partially_paid"]),
    canViewExpenses
      ? supabase.from("expenses").select("amount").eq("business_id", businessId).gte("expense_date", monthStart)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("sales").select("total,status").eq("business_id",businessId).gte("sold_at",todayStart).lt("sold_at",tomorrowStart),
    canViewExpenses
      ? supabase.from("expenses").select("amount").eq("business_id",businessId).eq("expense_date",today)
      : Promise.resolve({data:[],error:null})
  ]);
  if (salesResult.error || productsResult.error || customersResult.error || debtsResult.error || expensesResult.error || todaySalesResult.error || todayExpensesResult.error) {
    throw new Error("Dashboard information could not be loaded.");
  }

  const allSales = salesResult.data || [];
  const monthSales = allSales.filter((sale) => sale.status === "completed" && sale.sold_at >= startIso);
  const salesTotal = monthSales.reduce((sum, sale) => sum + Number(sale.total || 0), 0);
  const expensesTotal = (expensesResult.data || []).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const todaySales = (todaySalesResult.data || []).filter(sale=>sale.status==="completed");
  const todaySalesTotal = todaySales.reduce((sum,sale)=>sum+Number(sale.total||0),0);
  const todayExpensesTotal = (todayExpensesResult.data || []).reduce((sum,expense)=>sum+Number(expense.amount||0),0);
  const outstanding = (debtsResult.data || []).reduce((sum, debt) => sum + Number(debt.balance || 0), 0);
  const products = productsResult.data || [];
  const lowStock = products.filter((product) => Number(product.stock_quantity) <= Number(product.low_stock_threshold));
  const money = (amount: number) => new Intl.NumberFormat("en-NG", {
    style: "currency", currency: business.currency_code || "NGN", maximumFractionDigits: 2
  }).format(amount * exchangeRate);
  const shortDate = (value: string) => new Date(value).toLocaleDateString("en-NG", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos"
  });
  const monthLabel = new Date(monthStart + "T12:00:00+01:00").toLocaleDateString("en-NG", { month: "long", year: "numeric" });

  async function signOut() {
    "use server";
    const client = await createClient();
    await client.auth.signOut();
    redirect("/login");
  }

  return <main className="workspace-page dashboard-page">
    <header className="workspace-header">
      <Link href="/" className="auth-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="40" height="40" /><span>BizManager<small>EROCORE TECHNOLOGIES</small></span></Link>
      <form action={signOut}><button className="secondary-button">Sign out</button></form>
    </header>
    <section className="dashboard-content">
      <div className="dashboard-heading">
        <div><p className="eyebrow">BUSINESS OVERVIEW · {monthLabel.toUpperCase()}</p><h1>Good day, {business.name}</h1><p className="muted">Here’s what’s happening in your business today.</p></div>
        <span className="dashboard-live"><i /> Workspace active</span>
      </div>

      <div className="dashboard-metrics">
        <article className="dashboard-metric dashboard-metric-primary"><span>Sales today</span><strong>{money(todaySalesTotal)}</strong><small>{todaySales.length} completed {todaySales.length === 1 ? "sale" : "sales"}</small><span className="dashboard-metric-icon">↗</span></article>
        {canViewExpenses && <article className="dashboard-metric"><span>Expenses today</span><strong>{money(todayExpensesTotal)}</strong><small>Expenses recorded today</small><span className="dashboard-metric-icon">−</span></article>}
        <article className="dashboard-metric dashboard-metric-primary"><span>Sales this month</span><strong>{money(salesTotal)}</strong><small>{monthSales.length} completed {monthSales.length === 1 ? "sale" : "sales"}</small><span className="dashboard-metric-icon">↗</span></article>
        {canViewExpenses && <article className="dashboard-metric"><span>Expenses this month</span><strong>{money(expensesTotal)}</strong><small>Recorded operating costs</small><span className="dashboard-metric-icon">−</span></article>}
        <article className="dashboard-metric"><span>Outstanding debts</span><strong>{money(outstanding)}</strong><small>Unpaid customer balances</small><span className="dashboard-metric-icon">◷</span></article>
        <article className="dashboard-metric"><span>Products in stock</span><strong>{products.length}</strong><small>{lowStock.length} need restocking</small><span className="dashboard-metric-icon">▦</span></article>
      </div>

      <div className="dashboard-main-grid">
        <section className="dashboard-panel">
          <div className="dashboard-panel-heading"><div><h2>Recent sales</h2><p>Your latest recorded transactions</p></div><Link href="/sales">View all sales <span>→</span></Link></div>
          {allSales.length ? <div className="dashboard-sales-list">{allSales.map((sale) => <div className="dashboard-sale-row" key={sale.id}>
            <span className="dashboard-sale-symbol">{business.currency_code}</span><div className="dashboard-sale-info"><b>Receipt #{sale.receipt_number}</b><small>{shortDate(sale.sold_at)} · {sale.payment_method}</small></div>
            <div className="dashboard-sale-amount"><b>{money(Number(sale.total || 0))}</b><small className={sale.status === "completed" ? "dashboard-status-complete" : "dashboard-status-muted"}>{sale.status}</small></div>
          </div>)}</div> : <div className="dashboard-empty"><span>▤</span><b>No sales recorded yet</b><p>Your latest sales will appear here.</p><Link href="/sales" className="primary-button">Record a sale</Link></div>}
        </section>

        <section className="dashboard-panel dashboard-stock-panel">
          <div className="dashboard-panel-heading"><div><h2>Stock watch</h2><p>Products at or below their alert level</p></div><Link href="/products">Inventory <span>→</span></Link></div>
          {lowStock.length ? <div className="dashboard-stock-list">{lowStock.slice(0, 5).map((product) => <div className="dashboard-stock-row" key={product.id}><span className="dashboard-stock-dot" /><div><b>{product.name}</b><small>Restock threshold: {product.low_stock_threshold}</small></div><strong>{product.stock_quantity} left</strong></div>)}</div> : <div className="dashboard-stock-clear"><span>✓</span><b>Stock levels look good</b><p>No active products are currently below their stock alert level.</p></div>}
          {lowStock.length > 5 && <p className="dashboard-more-stock">And {lowStock.length - 5} more products need attention.</p>}
        </section>
      </div>

      <section className="dashboard-quick-actions">
        <div><p className="eyebrow">SHORTCUTS</p><h2>Quick actions</h2><p>Get common tasks done without searching through the menu.</p></div>
        <div className="dashboard-action-grid">
          <Link href="/sales"><span>＋</span><b>New sale</b><small>Checkout a customer</small></Link>
          <Link href="/products"><span>▦</span><b>Add product</b><small>Update your inventory</small></Link>
          <Link href="/customers"><span>♙</span><b>Add customer</b><small>Manage customer records</small></Link>
          {canViewExpenses && <Link href="/expenses"><span>−</span><b>Record expense</b><small>Log a business cost</small></Link>}
          <Link href="/reports"><span>▥</span><b>View reports</b><small>Review performance</small></Link>
        </div>
      </section>
      <p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
      <p className="dashboard-footnote">Business type: {business.category} · Currency: {business.currency_code} · Base currency: NGN · Your role: {role}</p>
    </section>
  </main>;
}
