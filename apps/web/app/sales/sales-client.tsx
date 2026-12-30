"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = { id:string; name:string; sku:string|null; unit:string; selling_price:number|string; stock_quantity:number|string; is_active:boolean };
type Customer = { id:string; name:string; phone:string|null };
type Sale = { id:string; receipt_number:string; status:string; payment_method:string; subtotal:number|string; discount:number|string; total:number|string; amount_paid:number|string; sold_at:string; customers:{name:string}|{name:string}[]|null; sale_items:{item_name:string;quantity:number|string;line_total:number|string}[] };
type CartLine = { product:Product; quantity:number };
type BusinessProfile = { phone:string|null; email:string|null; address:string|null; logoUrl:string|null; receiptFooter:string|null; showPhone:boolean; showEmail:boolean; showAddress:boolean };
type Receipt = { receipt_number:string; subtotal:number; discount:number; total:number; amount_paid:number; balance:number; items:{name:string;quantity:number;unitPrice:number;lineTotal:number}[]; customerName:string; soldAt:string; paymentMethod:string };
type Props = { businessId:string; businessName:string; currencyCode:string; businessProfile:BusinessProfile; role:string; initialProducts:Product[]; customers:Customer[]; initialSales:Sale[] };
const money=(n:number|string,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(n||0));
const customerName=(s:Sale)=>Array.isArray(s.customers)?s.customers[0]?.name:s.customers?.name;

export default function SalesClient({businessId,businessName,currencyCode,businessProfile,role,initialProducts,customers,initialSales}:Props){
 const router=useRouter(); const supabase=useMemo(()=>createClient(),[]);
 const [products,setProducts]=useState(initialProducts); const [sales,setSales]=useState(initialSales);
 useEffect(()=>{setProducts(initialProducts);setSales(initialSales)},[initialProducts,initialSales]);
 const [cart,setCart]=useState<CartLine[]>([]); const [search,setSearch]=useState("");
 const [customerId,setCustomerId]=useState(""); const [payment,setPayment]=useState("cash");
 const [paid,setPaid]=useState(""); const [discount,setDiscount]=useState("0"); const [notes,setNotes]=useState("");
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [receipt,setReceipt]=useState<Receipt|null>(null);
 const canSell=["owner","manager","cashier"].includes(role);
 const subtotal=cart.reduce((sum,line)=>sum+Number(line.product.selling_price)*line.quantity,0);
 const total=Math.max(0,subtotal-Math.max(0,Number(discount)||0));
 const amountPaid=payment==="credit"?(paid===""?0:Number(paid)):total;
 const balance=Math.max(0,total-amountPaid);
 const available=products.filter(p=>Number(p.stock_quantity)>0 && (p.name+" "+(p.sku||"")).toLowerCase().includes(search.toLowerCase()));
 function add(product:Product){setCart(old=>{const found=old.find(x=>x.product.id===product.id);if(found){if(found.quantity+1>Number(product.stock_quantity))return old;return old.map(x=>x.product.id===product.id?{...x,quantity:x.quantity+1}:x)}return [...old,{product,quantity:1}]})}
 function setQty(id:string,value:number){setCart(old=>old.map(x=>x.product.id===id?{...x,quantity:Math.max(1,Math.min(Number(x.product.stock_quantity),value||1))}:x))}
 function remove(id:string){setCart(old=>old.filter(x=>x.product.id!==id))}
 async function checkout(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setReceipt(null);
  if(!cart.length){setError("Add at least one product.");setBusy(false);return}
  if(Number(discount)<0||Number(discount)>subtotal){setError("Discount must be between zero and subtotal.");setBusy(false);return}
  if(payment==="credit"&&(!customerId||amountPaid<0||amountPaid>total)){setError("Choose a customer and enter a valid amount paid.");setBusy(false);return}
  const {data,error:saveError}=await supabase.rpc("complete_sale",{p_business_id:businessId,p_items:cart.map(x=>({product_id:x.product.id,quantity:x.quantity})),p_payment_method:payment,p_amount_paid:payment==="credit"?amountPaid:null,p_discount:Number(discount),p_customer_id:customerId||null,p_notes:notes});
  if(saveError){setError(saveError.message)}else{
   const saved=data as {receipt_number:string;subtotal:number;discount:number;total:number;amount_paid:number;balance:number};
   setReceipt({...saved,items:cart.map(line=>({name:line.product.name,quantity:line.quantity,unitPrice:Number(line.product.selling_price),lineTotal:Number(line.product.selling_price)*line.quantity})),customerName:customers.find(c=>c.id===customerId)?.name||"Walk-in customer",soldAt:new Date().toISOString(),paymentMethod:payment});
   setCart([]);setDiscount("0");setPaid("");setNotes("");router.refresh();
  }
  setBusy(false);
 }
 return <main className="sales-page">
  <header className="products-header"><Link href="/dashboard" className="products-brand"><span className="brand-mark">B</span><span>BizManager<small>{businessName}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><span className="current">Sales</span></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
  <section className="sales-content"><div className="products-title-row"><div><p className="eyebrow">REVENUE MANAGEMENT</p><h1>Sales &amp; checkout</h1><p className="muted">Create a sale and automatically update inventory.</p></div><span className="sale-count">{sales.length} recent sales</span></div>
  {error&&<p className="inventory-message error">{error}</p>}
  {receipt&&<section className="receipt-panel">
   <div className="receipt-actions no-print"><span className="receipt-ready"><span className="receipt-check">✓</span><span><b>Sale completed</b><small>Receipt {receipt.receipt_number}</small></span></span><div><button type="button" className="secondary-button" onClick={()=>window.print()}>Print receipt</button><button type="button" className="table-action" onClick={()=>setReceipt(null)}>Dismiss</button></div></div>
   <div id="printable-receipt" className="printable-receipt">
    <div className="receipt-business">
     {businessProfile.logoUrl&&<img src={businessProfile.logoUrl} alt="" className="receipt-logo"/>}
     <h2>{businessName}</h2>
     {businessProfile.showAddress&&businessProfile.address&&<p>{businessProfile.address}</p>}
     {businessProfile.showPhone&&businessProfile.phone&&<p>{businessProfile.phone}</p>}
     {businessProfile.showEmail&&businessProfile.email&&<p>{businessProfile.email}</p>}
    </div>
    <div className="receipt-meta"><b>SALES RECEIPT</b><span>{receipt.receipt_number}</span><span>{new Date(receipt.soldAt).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</span><span>Customer: {receipt.customerName}</span><span>Payment: {receipt.paymentMethod}</span></div>
    <table className="receipt-items"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>{receipt.items.map((item,index)=><tr key={index}><td>{item.name}</td><td>{item.quantity}</td><td>{money(item.unitPrice,currencyCode)}</td><td>{money(item.lineTotal,currencyCode)}</td></tr>)}</tbody></table>
    <div className="receipt-totals"><div><span>Subtotal</span><b>{money(receipt.subtotal,currencyCode)}</b></div><div><span>Discount</span><b>−{money(receipt.discount,currencyCode)}</b></div><div className="receipt-grand"><span>Total</span><strong>{money(receipt.total,currencyCode)}</strong></div><div><span>Amount paid</span><b>{money(receipt.amount_paid,currencyCode)}</b></div>{receipt.balance>0&&<div><span>Balance due</span><b>{money(receipt.balance,currencyCode)}</b></div>}</div>
    <p className="receipt-thanks">{businessProfile.receiptFooter||"Thank you for your business!"}</p>
   </div>
  </section>}
  <div className="sales-layout"><section className="inventory-card sale-products"><div className="inventory-card-heading"><div><h2>Choose products</h2><p>Select items to add to this sale</p></div></div><input className="sale-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products by name or SKU..."/><div className="sale-product-grid">{available.map(p=><button type="button" className="sale-product-option" key={p.id} onClick={()=>add(p)} disabled={!canSell}><span className="sale-product-symbol">＋</span><b>{p.name}</b><small>{p.sku||"No SKU"} · {Number(p.stock_quantity)} {p.unit} available</small><strong>{money(p.selling_price,currencyCode)}</strong></button>)}{available.length===0&&<p className="empty-products">No in-stock products match your search.</p>}</div></section>
  <section className="inventory-card checkout-card"><div className="inventory-card-heading"><div><h2>Current sale</h2><p>{cart.length} different product(s)</p></div><button className="table-action" type="button" onClick={()=>setCart([])}>Clear</button></div>
   {cart.length===0?<div className="empty-cart"><span>▤</span><b>Your cart is empty</b><small>Choose products to begin checkout.</small></div>:<div className="cart-lines">{cart.map(line=><div className="cart-line" key={line.product.id}><div><b>{line.product.name}</b><small>{money(line.product.selling_price,currencyCode)} each</small></div><input aria-label={"Quantity of "+line.product.name} type="number" min="1" max={Number(line.product.stock_quantity)} step="0.001" value={line.quantity} onChange={e=>setQty(line.product.id,Number(e.target.value))}/><strong>{money(Number(line.product.selling_price)*line.quantity,currencyCode)}</strong><button type="button" aria-label="Remove item" onClick={()=>remove(line.product.id)}>×</button></div>)}</div>}
   <form className="checkout-form" onSubmit={checkout}>
    <label>Customer (optional)<select value={customerId} onChange={e=>setCustomerId(e.target.value)}><option value="">Walk-in customer</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?" · "+c.phone:""}</option>)}</select></label>
    <label>Discount<input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
    <label>Payment method<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option><option value="credit">Credit / part payment</option></select></label>
    {payment==="credit"&&<label>Amount paid now<input type="number" min="0" max={total} step="0.01" value={paid} onChange={e=>setPaid(e.target.value)} placeholder="0.00"/></label>}
    <label>Sale note (optional)<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional note"/></label>
    <div className="sale-totals"><div><span>Subtotal</span><b>{money(subtotal,currencyCode)}</b></div><div><span>Discount</span><b>−{money(discount,currencyCode)}</b></div><div className="grand-total"><span>Total due</span><strong>{money(total,currencyCode)}</strong></div>{payment==="credit"&&<div><span>Outstanding</span><b>{money(balance,currencyCode)}</b></div>}</div>
    <button className="primary-button checkout-button" disabled={busy||!canSell||cart.length===0}>{busy?"Processing sale...":"Complete sale"}</button>
    <small className="checkout-hint">Inventory is deducted only after the sale is successfully saved.</small>
   </form>
  </section></div>
  <section className="inventory-card sales-history"><div className="inventory-card-heading"><div><h2>Recent sales</h2><p>Latest 50 transactions</p></div></div><div className="product-table-wrap"><table className="product-table sales-table"><thead><tr><th>RECEIPT</th><th>CUSTOMER</th><th>DATE</th><th>PAYMENT</th><th>TOTAL</th><th>PAID</th><th>STATUS</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td><b>{s.receipt_number}</b></td><td>{customerName(s)||"Walk-in"}</td><td>{new Date(s.sold_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</td><td>{s.payment_method}</td><td><b>{money(s.total,currencyCode)}</b></td><td>{money(s.amount_paid,currencyCode)}</td><td><span className={s.status==="completed"?"product-status active":"product-status inactive"}>{s.status}</span></td></tr>)}{sales.length===0&&<tr><td colSpan={7} className="empty-products">No sales recorded yet.</td></tr>}</tbody></table></div></section>
  <p className="inventory-footnote">Each completed sale stores item prices and costs, records stock movements and creates a customer debt for any unpaid balance.</p>
 </section></main>;
}
