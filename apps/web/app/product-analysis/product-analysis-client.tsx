"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Product = { id:string; name:string; sku:string|null; selling_price:number|string };
type Item = { product_id:string|null; sale_id:string; quantity:number|string; unit_price:number|string; line_total:number|string; unit_cost:number|string };
type Sale = { id:string; sold_at:string; status:string };
type Props = { businessName:string; currencyCode:string; exchangeRate:number; products:Product[]; items:Item[]; sales:Sale[] };

const money=(n:number,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(n);

export default function ProductAnalysisClient({businessName,currencyCode,exchangeRate,products,items,sales}:Props){
 const [productId,setProductId]=useState(products[0]?.id||"");
 const [month,setMonth]=useState(new Date().toISOString().slice(0,7));
 const product=products.find(p=>p.id===productId);
 const saleDates=useMemo(()=>new Map(sales.map(s=>[s.id,s])),[sales]);
 const rows=useMemo(()=>items.filter(i=>i.product_id===productId).map(i=>({item:i,sale:saleDates.get(i.sale_id)})).filter(x=>x.sale&&x.sale.status==="completed"&&x.sale.sold_at.slice(0,7)===month).sort((a,b)=>a.sale!.sold_at.localeCompare(b.sale!.sold_at)),[items,productId,month,saleDates]);
 const periodRows=useMemo(()=>items.map(item=>({item,sale:saleDates.get(item.sale_id)})).filter(x=>x.sale&&x.sale.status==="completed"&&x.sale.sold_at.slice(0,7)===month&&x.item.product_id),[items,month,saleDates]);
 const productRankings=useMemo(()=>{
  const productNames=new Map(products.map(p=>[p.id,p.name]));
  const rank=(totals:Map<string,number>)=>[...totals.entries()].map(([id,quantity])=>({id,name:productNames.get(id)||"Unknown product",quantity})).sort((a,b)=>b.quantity-a.quantity||a.name.localeCompare(b.name));
  const byDay=new Map<string,Map<string,number>>();
  const byMonth=new Map<string,number>();
  for(const {item,sale} of periodRows){
   const id=item.product_id!;
   const day=sale!.sold_at.slice(0,10);
   const dayTotals=byDay.get(day)||new Map<string,number>();
   dayTotals.set(id,(dayTotals.get(id)||0)+Number(item.quantity||0));
   byDay.set(day,dayTotals);
   byMonth.set(id,(byMonth.get(id)||0)+Number(item.quantity||0));
  }
  return {daily:[...byDay.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,totals])=>({date,ranked:rank(totals)})),monthly:rank(byMonth)};
 },[periodRows,products]);
 const formatRank=(entry:{name:string;quantity:number}|undefined)=>entry?entry.name+" · "+entry.quantity.toLocaleString("en-NG")+" sold":"—";
 const latestSoldProducts=useMemo(()=>{
  const productNames=new Map(products.map(p=>[p.id,p.name]));
  return [...periodRows].sort((a,b)=>b.sale!.sold_at.localeCompare(a.sale!.sold_at)).slice(0,2).map(({item})=>productNames.get(item.product_id!)||"Unknown product");
 },[periodRows,products]);
 const topTwoProducts=productRankings.monthly.slice(0,2).map(entry=>entry.name);


 const daily=useMemo(()=>{
  const map=new Map<string,{revenue:number;cost:number;sales:number}>();
  for(const row of rows){const key=row.sale!.sold_at.slice(0,10);const v=map.get(key)||{revenue:0,cost:0,sales:0};v.revenue+=Number(row.item.line_total);v.cost+=Number(row.item.quantity)*Number(row.item.unit_cost);v.sales+=1;map.set(key,v)}
  return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,v])=>({date,...v}));
 },[rows]);
 const totals=rows.reduce((a,r)=>({revenue:a.revenue+Number(r.item.line_total),cost:a.cost+Number(r.item.quantity)*Number(r.item.unit_cost)}),{revenue:0,cost:0});
 const daysInMonth=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate();
 const maxRevenue=Math.max(1,...daily.map(d=>d.revenue));
 const fmt=(n:number)=>money(n*exchangeRate,currencyCode);
 return <main className="products-page">
  <header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36"/><span>BizManager<small>{businessName}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><span className="current">Product analysis</span></nav><Link className="secondary-button" href="/products">Back to products</Link></header>
  <section className="products-content">
   <div className="products-title-row"><div><p className="eyebrow">PRODUCT PERFORMANCE</p><h1>Product analysis</h1><p className="muted">Review daily and monthly sales performance for an individual product.</p></div><span className="sale-count">Product performance</span></div>
   <section className="inventory-card"><div className="analysis-filter-grid"><label>Select product<select value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Choose a product</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Analysis month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label></div></section>
   {!product?<section className="inventory-card"><p className="empty-products">Select a product to view its analysis.</p></section>:<>
    <div className="analysis-product-heading"><div><h2>{product.name}</h2></div><span className="product-status active">Selected product</span></div>
    <div className="report-grid"><article className="report-card"><span>Sales revenue</span><strong>{fmt(totals.revenue)}</strong><small>After item-level discounts</small></article><article className="report-card"><span>Estimated gross profit</span><strong>{fmt(totals.revenue-totals.cost)}</strong><small>Using saved item cost</small></article><article className="report-card"><span>Product line entries</span><strong>{rows.length}</strong><small>Product line entries</small></article></div>
    <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Daily performance</h2><p>Revenue and completed sale entries by day · {month}</p></div></div>
     {daily.length?<><div className="analysis-chart">{daily.map(d=><div className="analysis-bar-row" key={d.date}><span>{new Date(d.date+"T12:00:00").toLocaleDateString("en-NG",{day:"numeric",month:"short"})}</span><div className="analysis-bar-track"><i style={{width:(d.revenue/maxRevenue*100)+"%"}}/></div><b>{fmt(d.revenue)}</b><small>{d.sales} sale entries</small></div>)}</div>
      <div className="product-table-wrap"><table className="product-table"><thead><tr><th>DATE</th><th>REVENUE</th><th>EST. PROFIT</th><th>LINE ENTRIES</th></tr></thead><tbody>{daily.map(d=><tr key={d.date}><td>{new Date(d.date+"T12:00:00").toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"})}</td><td>{fmt(d.revenue)}</td><td>{fmt(d.revenue-d.cost)}</td><td>{d.sales}</td></tr>)}</tbody></table></div>
     </>:<p className="empty-products">No completed sales for this product in the selected month.</p>}
    </section>
    <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Top and latest sold products</h2><p>Only the two highest-selling products and two most recently sold products · {month}</p></div></div>
     <div className="analysis-summary-grid"><div><span>Top 2 most sold products this month</span>{topTwoProducts.length?<ol>{topTwoProducts.map((name,index)=><li key={index}><b>{name}</b></li>)}</ol>:<b>—</b>}</div><div><span>Last 2 sold products</span>{latestSoldProducts.length?<ol>{latestSoldProducts.map((name,index)=><li key={index}><b>{name}</b></li>)}</ol>:<b>—</b>}</div></div>
    </section>
    <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Monthly summary</h2><p>Performance overview for {new Date(month+"-01T12:00:00").toLocaleDateString("en-NG",{month:"long",year:"numeric"})}</p></div></div><div className="analysis-summary-grid"><div><span>Days with sales</span><b>{daily.length} / {daysInMonth}</b></div><div><span>Average daily revenue</span><b>{fmt(daily.length?totals.revenue/daily.length:0)}</b></div><div><span>Cost of goods sold</span><b>{fmt(totals.cost)}</b></div></div></section>
   </>}
   <p className="inventory-footnote">Analysis includes completed sales only. Estimated profit uses the cost snapshot recorded on each sale item and does not include operating expenses.</p>
  </section>
 </main>;
}
