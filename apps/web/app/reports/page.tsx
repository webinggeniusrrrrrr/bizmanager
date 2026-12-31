import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ReportExport from "./report-export";
import { getNgnExchangeRate } from "@/lib/currency";

export default async function ReportsPage(){
 const supabase=await createClient(); const {data:claims}=await supabase.auth.getClaims(); const userId=claims?.claims?.sub;
 if(!userId)redirect("/login");
 const {data:members}=await supabase.from("business_members").select("business_id,role").eq("user_id",userId).limit(1);
 if(!members?.length)redirect("/setup");
 if(!["owner","manager"].includes(members[0].role))redirect("/dashboard");
 const businessId=members[0].business_id as string;
 const {data:business}=await supabase.from("businesses").select("name,currency_code").eq("id",businessId).single();
 const exchangeRate=await getNgnExchangeRate(business?.currency_code||"NGN");
 const now=new Date(); const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit"}).formatToParts(now);
 const year=parts.find(p=>p.type==="year")?.value||String(now.getFullYear()); const month=parts.find(p=>p.type==="month")?.value||String(now.getMonth()+1).padStart(2,"0");
 const monthStart=year+"-"+month+"-01"; const startIso=new Date(monthStart+"T00:00:00+01:00").toISOString();
 const [{data:sales,error:salesError},{data:items,error:itemsError},{data:expenses,error:expensesError},{data:debts,error:debtsError}]=await Promise.all([
  supabase.from("sales").select("id,total,discount,status,sold_at").eq("business_id",businessId).gte("sold_at",startIso).eq("status","completed"),
  supabase.from("sale_items").select("sale_id,quantity,unit_cost").eq("business_id",businessId),
  supabase.from("expenses").select("amount,category,expense_date").eq("business_id",businessId).gte("expense_date",monthStart),
  supabase.from("customer_debts").select("balance,status").eq("business_id",businessId).in("status",["open","partially_paid"])
 ]);
 if(salesError||itemsError||expensesError||debtsError)throw new Error("Unable to load financial report data. Check your access permissions.");
 const activeSales=sales||[]; const saleIds=new Set(activeSales.map(s=>s.id)); const netSales=activeSales.reduce((sum,s)=>sum+Number(s.total||0),0);
 const cogs=(items||[]).filter(i=>saleIds.has(i.sale_id)).reduce((sum,i)=>sum+Number(i.quantity||0)*Number(i.unit_cost||0),0);
 const grossProfit=netSales-cogs; const expenseTotal=(expenses||[]).reduce((sum,e)=>sum+Number(e.amount||0),0);
 const operatingProfit=grossProfit-expenseTotal; const receivables=(debts||[]).reduce((sum,d)=>sum+Number(d.balance||0),0);
 const money=(n:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:business?.currency_code||"NGN",maximumFractionDigits:2}).format(n*exchangeRate);
 const categories=Object.entries((expenses||[]).reduce((acc:Record<string,number>,e)=>{acc[e.category]=(acc[e.category]||0)+Number(e.amount||0);return acc;},{})).sort((a,b)=>b[1]-a[1]);
 const metrics=[["Net sales",netSales,"After recorded discounts"],["Cost of goods sold",cogs,"Based on saved item cost snapshots"],["Gross profit",grossProfit,"Net sales less cost of goods"],["Operating expenses",expenseTotal,"Expenses recorded this month"],["Estimated operating profit",operatingProfit,"Gross profit less operating expenses"],["Outstanding receivables",receivables,"Unpaid customer balances"]];
 return <main className="products-page"><header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{business?.name}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><Link href="/expenses">Expenses</Link><span className="current">Reports</span></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
 <section className="products-content"><div className="products-title-row"><div><p className="eyebrow">BUSINESS PERFORMANCE</p><h1>Financial reports</h1><p className="muted">Monthly overview · {new Date(monthStart+"T12:00:00+01:00").toLocaleDateString("en-NG",{month:"long",year:"numeric"})}</p></div><span className="sale-count">Live business data</span></div>
 <ReportExport businessName={business?.name||"Business"} period={new Date(monthStart+"T12:00:00+01:00").toLocaleDateString("en-NG",{month:"long",year:"numeric"})} metrics={metrics.map(([label,value,note])=>({label:String(label),value:money(Number(value)),note:String(note)}))} categories={categories.map(([category,amount])=>({category,amount:money(amount)}))} /><div className="report-grid">{metrics.map(([label,value,note])=><article className="report-card" key={String(label)}><span>{label}</span><strong>{money(Number(value))}</strong><small>{note}</small></article>)}</div>
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Expense breakdown</h2><p>Current month by category</p></div></div>{categories.length?<div className="report-breakdown">{categories.map(([category,amount])=><div className="report-breakdown-row" key={category}><b>{category}</b><span>{money(amount)}</span><i style={{width:Math.max(2,amount/Math.max(...categories.map(x=>x[1]))*100)+"%"}}/></div>)}</div>:<p className="empty-products">No expenses recorded for this month.</p>}</section>
 <p className="inventory-footnote">Operating profit is an estimate based on completed sales and recorded expenses. It excludes taxes, financing costs and unrecorded costs. Receivables are shown separately and are not counted as revenue a second time.</p>
 <p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
 </section></main>;
}
