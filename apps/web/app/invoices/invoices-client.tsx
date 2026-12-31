"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = { id:string; name:string; sku:string|null; unit:string; selling_price:number|string; is_active:boolean };
type Customer = { id:string; name:string; phone:string|null; email:string|null };
type InvoiceItem = { name:string; quantity:number; unit_price:number; line_total:number };
type Invoice = { id:string; invoice_number:string; customer_id:string|null; customer_name:string; customer_email:string|null; customer_phone:string|null; customer_address:string|null; issue_date:string; due_date:string|null; status:string; items:InvoiceItem[]; subtotal:number|string; discount:number|string; total:number|string; amount_paid:number|string; notes:string|null; created_at:string };
type Props = { businessId:string; businessName:string; currencyCode:string; exchangeRate:number; businessProfile:{phone:string|null;address:string|null;logoUrl:string|null}; products:Product[]; customers:Customer[]; initialInvoices:Invoice[]; userId:string };
type DraftLine = { key:number; productId:string; name:string; quantity:string; unitPrice:string };
const money=(value:number|string,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(value||0));
const today=()=>new Date().toISOString().slice(0,10);
const newLine=():DraftLine=>({key:Date.now()+Math.random(),productId:"",name:"",quantity:"1",unitPrice:"0"});

export default function InvoicesClient({businessId,businessName,currencyCode,exchangeRate,businessProfile,products,customers,initialInvoices,userId}:Props){
 const router=useRouter(); const supabase=useMemo(()=>createClient(),[]);
 const [invoices,setInvoices]=useState(initialInvoices); const [showForm,setShowForm]=useState(false);
 const [selected,setSelected]=useState<Invoice|null>(null); const [lines,setLines]=useState<DraftLine[]>([newLine()]);
 const [customerId,setCustomerId]=useState(""); const [customerName,setCustomerName]=useState(""); const [customerEmail,setCustomerEmail]=useState(""); const [customerPhone,setCustomerPhone]=useState(""); const [customerAddress,setCustomerAddress]=useState("");
 const [issueDate,setIssueDate]=useState(today()); const [dueDate,setDueDate]=useState(""); const [discount,setDiscount]=useState("0"); const [notes,setNotes]=useState(""); const [initialStatus,setInitialStatus]=useState("sent");
 const [paymentInput,setPaymentInput]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [query,setQuery]=useState(""); const [statusFilter,setStatusFilter]=useState("all");
 const validLines=lines.filter(line=>line.name.trim()&&Number(line.quantity)>0&&Number(line.unitPrice)>=0);
 const subtotal=validLines.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity)||0)*Math.max(0,Number(line.unitPrice)||0),0);
 const discountValue=Math.min(subtotal,Math.max(0,Number(discount)||0)); const total=Math.max(0,subtotal-discountValue);
 const filtered=invoices.filter(inv=>(statusFilter==="all"||(statusFilter==="overdue"?(inv.status!=="paid"&&!!inv.due_date&&inv.due_date<today()&&Number(inv.total)>Number(inv.amount_paid)):inv.status===statusFilter))&&[inv.invoice_number,inv.customer_name].join(" ").toLowerCase().includes(query.toLowerCase()));
 function updateLine(key:number,patch:Partial<DraftLine>){setLines(old=>old.map(line=>line.key===key?{...line,...patch}:line))}
 function chooseProduct(key:number,productId:string){const product=products.find(p=>p.id===productId);updateLine(key,product?{productId,name:product.name,unitPrice:String(Number(product.selling_price)*exchangeRate)}:{productId:"",name:"",unitPrice:"0"})}
 function resetForm(){setLines([newLine()]);setCustomerId("");setCustomerName("");setCustomerEmail("");setCustomerPhone("");setCustomerAddress("");setIssueDate(today());setDueDate("");setDiscount("0");setNotes("");setInitialStatus("sent");setShowForm(false);setError("")}
 async function saveInvoice(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setError("");
  if(!customerName.trim()){setError("Enter the customer's name.");return}
  const valid=validLines;
  if(!valid.length){setError("Add at least one valid invoice item.");return}
  if(discountValue>subtotal){setError("Discount cannot be greater than the subtotal.");return}
  if(dueDate&&dueDate<issueDate){setError("Due date cannot be earlier than the issue date.");return}
  setBusy(true);
  const baseSubtotal=subtotal/exchangeRate,baseDiscount=discountValue/exchangeRate,baseTotal=total/exchangeRate;
  const items=valid.map(line=>({name:line.name.trim(),quantity:Number(line.quantity),unit_price:Number(line.unitPrice)/exchangeRate,line_total:Number(line.quantity)*Number(line.unitPrice)/exchangeRate}));
  const {data,error:saveError}=await supabase.from("invoices").insert({business_id:businessId,customer_id:customerId||null,customer_name:customerName.trim(),customer_email:customerEmail.trim()||null,customer_phone:customerPhone.trim()||null,customer_address:customerAddress.trim()||null,issue_date:issueDate,due_date:dueDate||null,status:initialStatus,items,subtotal:baseSubtotal,discount:baseDiscount,total:baseTotal,amount_paid:0,notes:notes.trim()||null,created_by:userId}).select("*").single();
  if(saveError){setError("Invoice could not be saved: "+saveError.message);setBusy(false);return}
  setInvoices(old=>[data as Invoice,...old]);setSelected(data as Invoice);resetForm();router.refresh();setBusy(false);
 }
 async function markAsSent(invoice:Invoice){
  setBusy(true);setError("");
  const {data,error:saveError}=await supabase.from("invoices").update({status:"sent",updated_at:new Date().toISOString()}).eq("id",invoice.id).select("*").single();
  if(saveError){setError("Invoice status could not be updated: "+saveError.message)}else{const updated=data as Invoice;setInvoices(old=>old.map(item=>item.id===updated.id?updated:item));setSelected(updated)}
  setBusy(false);
 }
 async function recordPayment(invoice:Invoice){
  const entered=Number(paymentInput);const nextPaid=Number(invoice.amount_paid)+entered/exchangeRate;
  if(!Number.isFinite(entered)||entered<=0){setError("Enter a valid payment amount.");return}
  if(nextPaid>Number(invoice.total)+0.005){setError("Payment cannot be greater than the outstanding balance.");return}
  setBusy(true);setError("");
  const status=nextPaid>=Number(invoice.total)-0.005?"paid":"partially_paid";
  const {data,error:saveError}=await supabase.from("invoices").update({amount_paid:nextPaid,status,updated_at:new Date().toISOString()}).eq("id",invoice.id).select("*").single();
  if(saveError){setError("Payment could not be saved: "+saveError.message)}else{const updated=data as Invoice;setInvoices(old=>old.map(item=>item.id===updated.id?updated:item));setSelected(updated);setPaymentInput("");}
  setBusy(false);
 }
 function invoiceStatus(inv:Invoice){if(inv.status!=="paid"&&inv.due_date&&inv.due_date<today()&&Number(inv.total)>Number(inv.amount_paid))return "overdue";return inv.status}
 function printInvoice(){window.print()}
 const outstanding=invoices.reduce((sum,inv)=>sum+Math.max(0,Number(inv.total)-Number(inv.amount_paid)),0);
 const issued=invoices.reduce((sum,inv)=>sum+Number(inv.total),0);
 const display=(n:number|string)=>money(Number(n)*exchangeRate,currencyCode);
 return <main className="products-page invoices-page">
  <header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36"/><span>BizManager<small>{businessName}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/sales">Sales</Link><span className="current">Invoices</span><Link href="/customers">Customers</Link></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
  <section className="products-content">
   <div className="products-title-row"><div><p className="eyebrow">BILLING &amp; PAYMENTS</p><h1>Invoices</h1><p className="muted">Create professional invoices, track due dates and record customer payments.</p></div><button className="primary-button" type="button" onClick={()=>{setSelected(null);setShowForm(!showForm);setError("")}}>{showForm?"Close form":"＋ Create invoice"}</button></div>
   {error&&<p className="inventory-message error">{error}</p>}
   <div className="report-grid invoice-stats"><article className="report-card"><span>Total invoices</span><strong>{invoices.length}</strong><small>Invoices created</small></article><article className="report-card"><span>Total invoiced</span><strong>{display(issued)}</strong><small>Before outstanding payments</small></article><article className="report-card"><span>Outstanding</span><strong>{display(outstanding)}</strong><small>Awaiting customer payment</small></article></div>
   {showForm&&<section className="inventory-card invoice-form-card"><div className="inventory-card-heading"><div><h2>Create new invoice</h2><p>Invoice amounts are saved in NGN and shown in {currencyCode}.</p></div></div>
    <form className="invoice-form" onSubmit={saveInvoice}>
     <div className="invoice-form-grid">
      <label>Customer<select value={customerId} onChange={e=>{const id=e.target.value;setCustomerId(id);const c=customers.find(x=>x.id===id);if(c){setCustomerName(c.name);setCustomerEmail(c.email||"");setCustomerPhone(c.phone||"")}}}><option value="">New / enter customer details</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Customer name<input value={customerName} onChange={e=>setCustomerName(e.target.value)} required placeholder="Customer or company name"/></label>
      <label>Email<input type="email" value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} placeholder="customer@example.com"/></label>
      <label>Phone<input value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} placeholder="Phone number"/></label>
      <label className="invoice-wide">Billing address<input value={customerAddress} onChange={e=>setCustomerAddress(e.target.value)} placeholder="Customer billing address"/></label>
      <label>Issue date<input type="date" value={issueDate} onChange={e=>setIssueDate(e.target.value)} required/></label>
      <label>Due date<input type="date" min={issueDate} value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
     </div>
     <div className="invoice-lines-heading"><div><h3>Invoice items</h3><p>Add products or enter a custom item.</p></div><button type="button" className="secondary-button" onClick={()=>setLines(old=>[...old,newLine()])}>＋ Add item</button></div>
     <div className="invoice-line-list">{lines.map(line=><div className="invoice-line" key={line.key}>
      <label>Product (optional)<select value={line.productId} onChange={e=>chooseProduct(line.key,e.target.value)}><option value="">Custom item</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?" · "+p.sku:""}</option>)}</select></label>
      <label>Description<input value={line.name} onChange={e=>updateLine(line.key,{name:e.target.value})} placeholder="Item or service description" required/></label>
      <label>Qty<input type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>updateLine(line.key,{quantity:e.target.value})} required/></label>
      <label>Unit price ({currencyCode})<input type="number" min="0" step="0.01" value={line.unitPrice} onChange={e=>updateLine(line.key,{unitPrice:e.target.value})} required/></label>
      <strong>{money((Number(line.quantity)||0)*(Number(line.unitPrice)||0),currencyCode)}</strong>
      <button type="button" className="table-action invoice-remove" aria-label="Remove item" onClick={()=>setLines(old=>old.length>1?old.filter(x=>x.key!==line.key):[newLine()])}>×</button>
     </div>)}</div>
     <div className="invoice-bottom-grid"><label>Discount ({currencyCode})<input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Notes / payment instructions<textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Bank details, payment terms or a thank-you note"/></label><div className="invoice-total-box"><div><span>Subtotal</span><b>{money(subtotal,currencyCode)}</b></div><div><span>Discount</span><b>−{money(discountValue,currencyCode)}</b></div><div className="invoice-grand"><span>Total due</span><strong>{money(total,currencyCode)}</strong></div></div></div>
     <div className="form-actions"><button type="button" className="secondary-button" onClick={resetForm}>Cancel</button><label className="invoice-status-choice">Save as<select value={initialStatus} onChange={e=>setInitialStatus(e.target.value)}><option value="draft">Draft</option><option value="sent">Issued / sent</option></select></label><button className="primary-button" disabled={busy}>{busy?"Saving invoice…":"Save invoice"}</button></div>
    </form>
   </section>}
   <section className="inventory-card invoice-list-card"><div className="inventory-card-heading"><div><h2>Invoice history</h2><p>View, print and follow up on customer invoices.</p></div><span className="sale-count">{filtered.length} invoices</span></div>
    <div className="invoice-filters"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search invoice number or customer…"/><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="draft">Draft</option><option value="sent">Sent</option><option value="partially_paid">Partially paid</option><option value="paid">Paid</option><option value="overdue">Overdue</option></select></div>
    <div className="product-table-wrap"><table className="product-table"><thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>ISSUED</th><th>DUE DATE</th><th>TOTAL</th><th>OUTSTANDING</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{filtered.map(inv=><tr key={inv.id}><td><b>{inv.invoice_number}</b></td><td>{inv.customer_name}</td><td>{new Date(inv.issue_date+"T00:00:00").toLocaleDateString("en-NG")}</td><td>{inv.due_date?new Date(inv.due_date+"T00:00:00").toLocaleDateString("en-NG"):"—"}</td><td><b>{display(inv.total)}</b></td><td>{display(Math.max(0,Number(inv.total)-Number(inv.amount_paid)))}</td><td><span className={"invoice-status-badge "+invoiceStatus(inv)}>{invoiceStatus(inv).replace("_"," ")}</span></td><td><button className="table-action" type="button" onClick={()=>{setSelected(inv);setShowForm(false);setError("")}}>View</button><button className="table-action" type="button" onClick={()=>{setSelected(inv);setTimeout(()=>window.print(),50)}}>Print</button></td></tr>)}{!filtered.length&&<tr><td colSpan={8} className="empty-products">No invoices found. Create your first invoice above.</td></tr>}</tbody></table></div>
   </section>
   {selected&&<section className="inventory-card invoice-detail-card"><div className="inventory-card-heading"><div><h2>{selected.invoice_number}</h2><p>Invoice details and payment tracking</p></div><div className="invoice-detail-actions">{selected.status==="draft"&&<button className="secondary-button" disabled={busy} onClick={()=>void markAsSent(selected)}>Mark as sent</button>}<button className="secondary-button" onClick={printInvoice}>Print / Save PDF</button><button className="table-action" onClick={()=>setSelected(null)}>Close</button></div></div>
    <div className="invoice-preview" id="invoice-print-area">
     <div className="invoice-preview-head">{businessProfile.logoUrl&&<img src={businessProfile.logoUrl} alt="" className="invoice-logo"/>}<div><h2>{businessName}</h2>{businessProfile.address&&<p>{businessProfile.address}</p>}{businessProfile.phone&&<p>{businessProfile.phone}</p>}</div><div className="invoice-preview-number"><span>INVOICE</span><strong>{selected.invoice_number}</strong><small>{selected.status.toUpperCase().replace("_"," ")}</small></div></div>
     <div className="invoice-preview-meta"><div><small>BILL TO</small><b>{selected.customer_name}</b>{selected.customer_address&&<span>{selected.customer_address}</span>}{selected.customer_email&&<span>{selected.customer_email}</span>}{selected.customer_phone&&<span>{selected.customer_phone}</span>}</div><div><small>ISSUE DATE</small><b>{new Date(selected.issue_date+"T00:00:00").toLocaleDateString("en-NG")}</b><small>DUE DATE</small><b>{selected.due_date?new Date(selected.due_date+"T00:00:00").toLocaleDateString("en-NG"):"Upon receipt"}</b></div></div>
     <div className="product-table-wrap"><table className="product-table invoice-preview-table"><thead><tr><th>DESCRIPTION</th><th>QTY</th><th>UNIT PRICE</th><th>AMOUNT</th></tr></thead><tbody>{(selected.items||[]).map((item,i)=><tr key={i}><td>{item.name}</td><td>{item.quantity}</td><td>{display(item.unit_price)}</td><td><b>{display(item.line_total)}</b></td></tr>)}</tbody></table></div>
     <div className="invoice-preview-totals"><div><span>Subtotal</span><b>{display(selected.subtotal)}</b></div><div><span>Discount</span><b>−{display(selected.discount)}</b></div><div className="invoice-grand"><span>Total</span><strong>{display(selected.total)}</strong></div><div><span>Amount paid</span><b>{display(selected.amount_paid)}</b></div><div className="invoice-balance"><span>Balance due</span><strong>{display(Math.max(0,Number(selected.total)-Number(selected.amount_paid)))}</strong></div></div>
     {selected.notes&&<div className="invoice-notes"><b>Notes / payment instructions</b><p>{selected.notes}</p></div>}
     <p className="invoice-thanks">Thank you for your business.</p>
    </div>
    {Number(selected.total)>Number(selected.amount_paid)&&<form className="invoice-payment-form no-print" onSubmit={e=>{e.preventDefault();void recordPayment(selected)}}><label>Record payment ({currencyCode})<input type="number" min="0.01" max={(Number(selected.total)-Number(selected.amount_paid))*exchangeRate} step="0.01" value={paymentInput} onChange={e=>setPaymentInput(e.target.value)} placeholder="Enter amount received" required/></label><button className="primary-button" disabled={busy}>{busy?"Saving…":"Record payment"}</button></form>}
   </section>}
   <p className="inventory-footnote">Invoice amounts are stored in NGN and converted to {currencyCode} for display. Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
  </section>
 </main>;
}
