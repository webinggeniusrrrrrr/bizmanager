"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = { id:string; name:string; sku:string|null; selling_price:number|string; is_active:boolean };
type Customer = { id:string; name:string; phone:string|null };
type Sale = { id:string; receipt_number:string; status:string; payment_method:string; subtotal:number|string; discount:number|string; total:number|string; amount_paid:number|string; sold_at:string; customers:{name:string}|{name:string}[]|null; sale_items:{item_name:string;quantity:number|string;line_total:number|string}[] };
type CartLine = { product:Product; quantity:number; unitType:string; sizeType:string };
type BusinessProfile = { phone:string|null; address:string|null; logoUrl:string|null; receiptFooter:string|null; showPhone:boolean; showAddress:boolean };
type Receipt = { receipt_number:string; subtotal:number; discount:number; total:number; amount_paid:number; balance:number; items:{name:string;quantity:number;unitType:string;sizeType:string;unitPrice:number;lineTotal:number}[]; soldAt:string; paymentMethod:string };
type Props = { businessId:string; businessName:string; currencyCode:string; exchangeRate:number; businessProfile:BusinessProfile; role:string; initialProducts:Product[]; customers:Customer[]; initialSales:Sale[] };
const money=(n:number|string,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(n||0));
const customerName=(s:Sale)=>Array.isArray(s.customers)?s.customers[0]?.name:s.customers?.name;

export default function SalesClient({businessId,businessName,currencyCode,exchangeRate,businessProfile,role,initialProducts,customers,initialSales}:Props){
 const router=useRouter(); const supabase=useMemo(()=>createClient(),[]);
 const [products,setProducts]=useState(initialProducts); const [sales,setSales]=useState(initialSales);
 const [cart,setCart]=useState<CartLine[]>([]); const [search,setSearch]=useState("");
 const [isOnline,setIsOnline]=useState(true); const [scanning,setScanning]=useState(false); const [scanError,setScanError]=useState(""); const videoRef=useRef<HTMLVideoElement|null>(null);
 useEffect(()=>{setProducts(initialProducts);setSales(initialSales)},[initialProducts,initialSales]);
 useEffect(()=>{setIsOnline(navigator.onLine);const on=()=>setIsOnline(true);const off=()=>setIsOnline(false);window.addEventListener("online",on);window.addEventListener("offline",off);try{const saved=localStorage.getItem("bizmanager-sale-draft-"+businessId);if(saved){const parsed=JSON.parse(saved) as CartLine[];if(Array.isArray(parsed))setCart(parsed)}}catch{}return()=>{window.removeEventListener("online",on);window.removeEventListener("offline",off)}},[businessId]);
 useEffect(()=>{try{if(cart.length)localStorage.setItem("bizmanager-sale-draft-"+businessId,JSON.stringify(cart));else localStorage.removeItem("bizmanager-sale-draft-"+businessId)}catch{}},[cart,businessId]);
 useEffect(()=>{if(!scanning)return;let stream:MediaStream|null=null;let timer:number|undefined;let stopped=false;const start=async()=>{try{const w=window as unknown as {BarcodeDetector?:new(options?:{formats:string[]})=>{detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>}};if(!w.BarcodeDetector)throw new Error("Barcode scanning is not supported in this browser. Use the product search instead.");if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera access is unavailable on this device.");stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}});if(stopped)return;const video=videoRef.current;if(!video)return;video.srcObject=stream;await video.play();const detector=new w.BarcodeDetector({formats:["ean_13","ean_8","upc_a","upc_e","code_128","code_39","code_93","codabar","itf","qr_code","data_matrix","pdf417","aztec"]});timer=window.setInterval(async()=>{try{const found=await detector.detect(video);if(found.length){const code=found[0].rawValue;const product=products.find(p=>(p.sku||"").toLowerCase()===code.toLowerCase());if(product){add(product);setSearch(code);setScanning(false);setScanError("")}else{setSearch(code);setScanError("No product SKU matches "+code+". Add this barcode as the product SKU.")}}}catch{}},500)}catch(e){setScanError(e instanceof Error?e.message:"Unable to start the barcode scanner.");setScanning(false)}};void start();return()=>{stopped=true;if(timer)window.clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())}},[scanning,products]);
 const [customerId,setCustomerId]=useState(""); const [payment,setPayment]=useState("cash");
 const [paid,setPaid]=useState(""); const [discount,setDiscount]=useState("0"); const [notes,setNotes]=useState("");
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [receipt,setReceipt]=useState<Receipt|null>(null);
 const canSell=["owner","manager","cashier"].includes(role);
 const subtotal=cart.reduce((sum,line)=>sum+Number(line.product.selling_price)*line.quantity,0);
 const discountBase=Math.max(0,Number(discount)||0)/exchangeRate;
 const total=Math.max(0,subtotal-discountBase);
 const amountPaid=payment==="credit"?(paid===""?0:Number(paid)/exchangeRate):total;
 const balance=Math.max(0,total-amountPaid);
 const available=products.filter(p=>(p.name+" "+(p.sku||"")).toLowerCase().includes(search.toLowerCase()));
 function add(product:Product){setCart(old=>old.some(x=>x.product.id===product.id)?old.map(x=>x.product.id===product.id?{...x,quantity:x.quantity+1}:x):[...old,{product,quantity:1,unitType:"unit",sizeType:""}])}
 function remove(id:string){setCart(old=>old.filter(x=>x.product.id!==id))}
 async function checkout(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setReceipt(null);
  if(!navigator.onLine){setError("You are offline. Your sale is saved as a draft on this device. Reconnect to complete checkout.");setBusy(false);return}
  if(!cart.length){setError("Add at least one product.");setBusy(false);return}
  if(Number(discount)<0||discountBase>subtotal){setError("Discount must be between zero and subtotal.");setBusy(false);return}
  if(payment==="credit"&&(!customerId||amountPaid<0||amountPaid>total)){setError("Choose a customer and enter a valid amount paid.");setBusy(false);return}
  const {data,error:saveError}=await supabase.rpc("complete_sale",{p_business_id:businessId,p_items:cart.map(x=>({product_id:x.product.id,quantity:x.quantity,unit_type:x.unitType,size_type:x.sizeType})),p_payment_method:payment,p_amount_paid:payment==="credit"?amountPaid:null,p_discount:discountBase,p_customer_id:customerId||null,p_notes:notes});
  if(saveError){setError(saveError.message)}else{
   const saved=data as {receipt_number:string;subtotal:number;discount:number;total:number;amount_paid:number;balance:number};
   setReceipt({...saved,items:cart.map(line=>({name:line.product.name,quantity:line.quantity,unitType:line.unitType,sizeType:line.sizeType,unitPrice:Number(line.product.selling_price)*exchangeRate,lineTotal:Number(line.product.selling_price)*line.quantity*exchangeRate})),soldAt:new Date().toISOString(),paymentMethod:payment});
   setCart([]);setDiscount("0");setPaid("");setNotes("");localStorage.removeItem("bizmanager-sale-draft-"+businessId);router.refresh();
  }
  setBusy(false);
 }
 return <main className="sales-page">
  <header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{businessName}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><span className="current">Sales</span></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
  <section className="sales-content"><div className="products-title-row"><div><p className="eyebrow">REVENUE MANAGEMENT</p><h1>Sales &amp; checkout</h1><p className="muted">Select products and complete checkout whenever you are ready.</p></div><span className="sale-count">{sales.length} recent sales</span></div>
  {error&&<p className="inventory-message error">{error}</p>}
  {receipt&&<section className="receipt-panel">
   <div className="receipt-actions no-print"><span className="receipt-ready"><span className="receipt-check">✓</span><span><b>Sale completed</b><small>Receipt {receipt.receipt_number}</small></span></span><div><button type="button" className="secondary-button" onClick={()=>window.print()}>Print receipt</button><button type="button" className="table-action" onClick={()=>setReceipt(null)}>Dismiss</button></div></div>
   <div id="printable-receipt" className="printable-receipt">
    <div className="receipt-business">
     {businessProfile.logoUrl&&<img src={businessProfile.logoUrl} alt="" className="receipt-logo"/>}
     <div className="receipt-business-details">
      <h2>{businessName}</h2>
     </div>
    </div>
    <div className="receipt-meta"><b>SALES RECEIPT</b>
     {businessProfile.showAddress&&businessProfile.address&&<span><strong>Address:</strong> {businessProfile.address}</span>}
     {businessProfile.showPhone&&businessProfile.phone&&<span><strong>Phone:</strong> {businessProfile.phone}</span>}
     <span>{receipt.receipt_number}</span><span>{new Date(receipt.soldAt).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</span><span>Payment: {receipt.paymentMethod}</span></div>
    <table className="receipt-items"><thead><tr><th>Item</th><th>Quantity</th><th>Size</th><th>Price</th><th>Total</th></tr></thead><tbody>{receipt.items.map((item,index)=><tr key={index}><td>{item.name}</td><td>{item.quantity} {item.unitType}</td><td>{item.sizeType||"—"}</td><td>{money(item.unitPrice,currencyCode)}</td><td>{money(item.lineTotal,currencyCode)}</td></tr>)}</tbody></table>
    <div className="receipt-totals"><div><span>Subtotal</span><b>{money(receipt.subtotal*exchangeRate,currencyCode)}</b></div><div><span>Discount</span><b>−{money(receipt.discount*exchangeRate,currencyCode)}</b></div><div className="receipt-grand"><span>Total</span><strong>{money(receipt.total*exchangeRate,currencyCode)}</strong></div><div><span>Amount paid</span><b>{money(receipt.amount_paid*exchangeRate,currencyCode)}</b></div>{receipt.balance>0&&<div><span>Balance due</span><b>{money(receipt.balance*exchangeRate,currencyCode)}</b></div>}</div>
    <p className="receipt-thanks">{businessProfile.receiptFooter||"Thank you for your business!"}</p>
   </div>
  </section>}
  {!isOnline&&<div className="inventory-message">You are offline. Your current cart is saved on this device as a draft. Reconnect to complete the sale.</div>}{isOnline&&cart.length>0&&<div className="inventory-message success">Saved sale draft restored or kept on this device. You can complete checkout while online.</div>}
  <div className="sales-layout"><section className="inventory-card sale-products"><div className="inventory-card-heading"><div><h2>Choose products</h2><p>Select items to add to this sale</p></div></div><div className="sale-search-row"><input className="sale-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products by name, SKU or barcode..."/><button type="button" className="secondary-button" onClick={()=>{setScanError("");setScanning(!scanning)}}>{scanning?"Stop scan":"Scan barcode"}</button></div>{scanning&&<div className="barcode-scanner"><video ref={videoRef} muted playsInline/><p>Point the camera at a product barcode.</p></div>}{scanError&&<p className="inventory-message">{scanError}</p>}{search.trim()&&<div className="sale-product-grid">{available.map(p=><button type="button" className="sale-product-option" key={p.id} onClick={()=>{add(p);setSearch("");}} disabled={!canSell}><span className="sale-product-symbol">＋</span><b>{p.name}</b><small>{p.sku||"No SKU"}</small><strong>{money(Number(p.selling_price)*exchangeRate,currencyCode)}</strong></button>)}{available.length===0&&<p className="empty-products">No products match your search.</p>}</div>}</section>
  <section className="inventory-card checkout-card"><div className="inventory-card-heading"><div><h2>Current sale</h2><p>{cart.length} different product(s)</p></div><button className="table-action" type="button" onClick={()=>setCart([])}>Clear</button></div>
   {cart.length===0?<div className="empty-cart"><span>▤</span><b>Your cart is empty</b><small>Choose products to begin checkout.</small></div>:<div className="cart-lines">{cart.map(line=><div className="cart-line" key={line.product.id}><div className="cart-line-info"><b>{line.product.name}</b><small>{money(Number(line.product.selling_price)*exchangeRate,currencyCode)} each</small></div><div className="cart-line-controls"><label>Quantity<input aria-label={`Quantity for ${line.product.name}`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>setCart(old=>old.map(x=>x.product.id===line.product.id?{...x,quantity:Math.max(0.001,Number(e.target.value)||0.001)}:x))}/></label><label>Unit<select aria-label={`Unit for ${line.product.name}`} value={line.unitType} onChange={e=>setCart(old=>old.map(x=>x.product.id===line.product.id?{...x,unitType:e.target.value}:x))}><option value=""> </option><option value="unit">Unit</option><option value="piece">Piece</option><option value="bottle">Bottle</option><option value="sachet">Sachet</option><option value="can">Can</option><option value="drink">Drink</option><option value="pack">Pack</option><option value="box">Box</option><option value="carton">Carton</option><option value="kg">Kg</option><option value="gram">Gram</option><option value="litre">Litre</option><option value="dozen">Dozen</option></select></label><label>Size<select aria-label={`Size for ${line.product.name}`} value={line.sizeType} onChange={e=>setCart(old=>old.map(x=>x.product.id===line.product.id?{...x,sizeType:e.target.value}:x))}><option value=""> </option><option value="Small">Small</option><option value="Medium">Medium</option><option value="Big">Big</option></select></label></div><div className="cart-line-bottom"><strong>{money(Number(line.product.selling_price)*line.quantity*exchangeRate,currencyCode)}</strong><button type="button" aria-label="Remove item" onClick={()=>remove(line.product.id)}>Remove</button></div></div>)}</div>}
   <form className="checkout-form" onSubmit={checkout}>
    <label>Customer (optional)<select value={customerId} onChange={e=>setCustomerId(e.target.value)}><option value="">No customer selected</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?" · "+c.phone:""}</option>)}</select></label>
    <label>Discount ({currencyCode})<input type="number" min="0" max={subtotal*exchangeRate} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
    <label>Payment method<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option><option value="credit">Credit / part payment</option></select></label>
    {payment==="credit"&&<label>Amount paid now ({currencyCode})<input type="number" min="0" max={total*exchangeRate} step="0.01" value={paid} onChange={e=>setPaid(e.target.value)} placeholder="0.00"/></label>}
    <label>Sale note (optional)<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional note"/></label>
    <div className="sale-totals"><div><span>Subtotal</span><b>{money(subtotal*exchangeRate,currencyCode)}</b></div><div><span>Discount</span><b>−{money(Number(discount),currencyCode)}</b></div><div className="grand-total"><span>Total due</span><strong>{money(total*exchangeRate,currencyCode)}</strong></div>{payment==="credit"&&<div><span>Outstanding</span><b>{money(balance*exchangeRate,currencyCode)}</b></div>}</div>
    <button className="primary-button checkout-button" disabled={busy||!isOnline||!canSell||cart.length===0}>{busy?"Processing sale...":"Complete sale"}</button>
    <small className="checkout-hint">{isOnline?"The sale is saved when checkout is completed.":"Reconnect to complete this saved draft."}</small>
   </form>
  </section></div>
  <section className="inventory-card sales-history"><div className="inventory-card-heading"><div><h2>Recent sales</h2><p>Latest 50 transactions</p></div></div><div className="product-table-wrap"><table className="product-table sales-table"><thead><tr><th>RECEIPT</th><th>CUSTOMER</th><th>DATE</th><th>PAYMENT</th><th>TOTAL</th><th>PAID</th><th>STATUS</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td><b>{s.receipt_number}</b></td><td>{customerName(s)||"—"}</td><td>{new Date(s.sold_at).toLocaleString("en-NG",{dateStyle:"medium",timeStyle:"short"})}</td><td>{s.payment_method}</td><td><b>{money(Number(s.total)*exchangeRate,currencyCode)}</b></td><td>{money(Number(s.amount_paid)*exchangeRate,currencyCode)}</td><td><span className={s.status==="completed"?"product-status active":"product-status inactive"}>{s.status}</span></td></tr>)}{sales.length===0&&<tr><td colSpan={7} className="empty-products">No sales recorded yet.</td></tr>}</tbody></table></div></section>
  <p className="inventory-footnote">Each completed sale stores item prices and costs in NGN and creates a customer debt for any unpaid balance.</p><p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
 </section></main>;
}
