"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Sale = {
 id:string; receipt_number:string; status:string; payment_method:string;
 subtotal:number|string; discount:number|string; total:number|string; amount_paid:number|string; sold_at:string;
 customers:{name:string;phone?:string|null}|{name:string;phone?:string|null}[]|null;
 sale_items:{item_name:string;quantity:number|string;line_total:number|string}[];
};
type Profile={phone:string|null;email:string|null;address:string|null;logoUrl:string|null;receiptFooter:string|null;showPhone:boolean;showEmail:boolean;showAddress:boolean};
type Props={businessName:string;currencyCode:string;businessProfile:Profile;initialSales:Sale[]};
const customer=(s:Sale)=>Array.isArray(s.customers)?s.customers[0]:s.customers;
const money=(v:number|string,c:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:c,maximumFractionDigits:2}).format(Number(v||0));
const dateText=(v:string)=>new Date(v).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Lagos"});

export default function TransactionsClient({businessName,currencyCode,businessProfile,initialSales}:Props){
 const [query,setQuery]=useState(""); const [period,setPeriod]=useState("all");
 const [status,setStatus]=useState("all");
 const [receipt,setReceipt]=useState<Sale|null>(null);
 const filtered=useMemo(()=>{
  const q=query.trim().toLowerCase();
  return initialSales.filter(s=>{
   const c=customer(s); const hay=[s.receipt_number,s.status,s.payment_method,c?.name||"",c?.phone||"",...s.sale_items.map(i=>i.item_name)].join(" ").toLowerCase();
   const now=new Date(); const saleDate=new Date(s.sold_at);
   const days=period==="today"?1:period==="7days"?7:period==="30days"?30:0;
   const recent=!days||(saleDate.getTime()>=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(days-1)).getTime());
   return (!q||hay.includes(q))&&(status==="all"||s.status===status)&&recent;
  }).sort((a,b)=>new Date(b.sold_at).getTime()-new Date(a.sold_at).getTime());
 },[initialSales,query,period,status]);
 function reset(){setQuery("");setPeriod("all");setStatus("all")}
 return <main className="sales-page"><header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{businessName}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/sales">Sales & checkout</Link><span className="current">Transactions</span></nav><Link className="secondary-button" href="/sales">New sale</Link></header>
 <section className="sales-content"><div className="products-title-row"><div><p className="eyebrow">BUSINESS RECORDS</p><h1>Transaction history</h1><p className="muted">Search, filter and print receipts for previous sales.</p></div><span className="sale-count">{filtered.length} of {initialSales.length} transactions</span></div>
 <section className="inventory-card transaction-filters"><div className="inventory-card-heading"><div><h2>Find a transaction</h2><p>Search by receipt, customer or item.</p></div><button type="button" className="table-action" onClick={reset}>Clear filters</button></div>
 <div className="transaction-filter-grid"><label>Search<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Receipt number, customer or item..."/></label>
 <label>Date range<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="all">All time</option><option value="today">Today</option><option value="7days">Last 7 days</option><option value="30days">Last 30 days</option></select></label>
 <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="completed">Completed</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option></select></label></div></section>
 <section className="inventory-card sales-history transaction-results"><div className="inventory-card-heading"><div><h2>Transactions</h2><p>Select “Print receipt” to print an earlier sale.</p></div></div><div className="product-table-wrap"><table className="product-table sales-table transaction-table"><thead><tr><th>RECEIPT</th><th>CUSTOMER</th><th>DATE</th><th>PAYMENT</th><th>TOTAL</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td><b>{s.receipt_number}</b></td><td>{customer(s)?.name||"Walk-in"}</td><td>{dateText(s.sold_at)}</td><td>{s.payment_method}</td><td><b>{money(s.total,currencyCode)}</b></td><td><span className={s.status==="completed"?"product-status active":"product-status inactive"}>{s.status}</span></td><td><button type="button" className="table-action" onClick={()=>setReceipt(s)}>Print receipt</button></td></tr>)}{filtered.length===0&&<tr><td colSpan={7} className="empty-products">No transactions match these filters.</td></tr>}</tbody></table></div></section>
 {receipt&&<section className="receipt-panel"><div className="receipt-actions no-print"><span className="receipt-ready"><span className="receipt-check">✓</span><span><b>Receipt ready to print</b><small>{receipt.receipt_number}</small></span></span><div><button type="button" className="secondary-button" onClick={()=>window.print()}>Print receipt</button><button type="button" className="table-action" onClick={()=>setReceipt(null)}>Close</button></div></div>
 <div id="printable-receipt" className="printable-receipt"><div className="receipt-business">{businessProfile.logoUrl&&<img src={businessProfile.logoUrl} alt="" className="receipt-logo"/>}<h2>{businessName}</h2>{businessProfile.showAddress&&businessProfile.address&&<p>{businessProfile.address}</p>}{businessProfile.showPhone&&businessProfile.phone&&<p>{businessProfile.phone}</p>}{businessProfile.showEmail&&businessProfile.email&&<p>{businessProfile.email}</p>}</div>
 <div className="receipt-meta"><b>SALES RECEIPT</b><span>{receipt.receipt_number}</span><span>{dateText(receipt.sold_at)}</span><span>Customer: {customer(receipt)?.name||"Walk-in customer"}</span><span>Payment: {receipt.payment_method}</span><span>Status: {receipt.status}</span></div>
 <table className="receipt-items"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>{receipt.sale_items.map((item,i)=>{const qty=Number(item.quantity||0);const line=Number(item.line_total||0);return <tr key={i}><td>{item.item_name}</td><td>{qty}</td><td>{money(qty?line/qty:line,currencyCode)}</td><td>{money(line,currencyCode)}</td></tr>})}</tbody></table>
 <div className="receipt-totals"><div><span>Subtotal</span><b>{money(receipt.subtotal,currencyCode)}</b></div><div><span>Discount</span><b>−{money(receipt.discount,currencyCode)}</b></div><div className="receipt-grand"><span>Total</span><strong>{money(receipt.total,currencyCode)}</strong></div><div><span>Amount paid</span><b>{money(receipt.amount_paid,currencyCode)}</b></div>{Number(receipt.total)-Number(receipt.amount_paid)>0&&<div><span>Balance due</span><b>{money(Number(receipt.total)-Number(receipt.amount_paid),currencyCode)}</b></div>}</div><p className="receipt-thanks">{businessProfile.receiptFooter||"Thank you for your business!"}</p></div></section>}
 <p className="inventory-footnote">Showing up to the latest 1,000 transactions. Search and filters apply to the loaded records.</p></section></main>;
}
