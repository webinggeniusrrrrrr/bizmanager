import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { convertToNgn, getNgnExchangeRate } from "@/lib/currency";

export default async function CustomersPage(){
 const supabase=await createClient();const {data:claims}=await supabase.auth.getClaims();const userId=claims?.claims?.sub;if(!userId)redirect("/login");
 const {data:member}=await supabase.from("business_members").select("business_id,role").eq("user_id",userId).limit(1).single();if(!member)redirect("/setup");
 const businessId=member.business_id as string;const role=member.role as string;
 const {data:business}=await supabase.from("businesses").select("name,currency_code").eq("id",businessId).single();
 const exchangeRate=await getNgnExchangeRate(business?.currency_code||"NGN");
 const [{data:customers,error:customerError},{data:debts,error:debtError}]=await Promise.all([
  supabase.from("customers").select("id,name,phone,email,notes,created_at").eq("business_id",businessId).order("name"),
  supabase.from("customer_debts").select("id,customer_id,original_amount,balance,due_date,status,created_at,customers(name)").eq("business_id",businessId).order("created_at",{ascending:false})
 ]);
 if(customerError||debtError)throw new Error("Customer records could not be loaded.");
 type DebtRow = { id: string; customer_id: string; original_amount: number | string; balance: number | string; due_date: string | null; status: string; created_at: string; customers: { name: string } | { name: string }[] | null };
 const debtRows = (debts || []) as unknown as DebtRow[];
 const canManage=["owner","manager","cashier"].includes(role);
 async function addCustomer(formData:FormData){
  "use server";const client=await createClient();const {data:auth}=await client.auth.getClaims();const uid=auth?.claims?.sub;if(!uid)redirect("/login");
  const {data:m}=await client.from("business_members").select("role").eq("business_id",businessId).eq("user_id",uid).single();
  if(!m||!["owner","manager","cashier"].includes(m.role))throw new Error("You cannot add customers.");
  const name=String(formData.get("name")||"").trim();const phone=String(formData.get("phone")||"").trim();const email=String(formData.get("email")||"").trim();const notes=String(formData.get("notes")||"").trim();
  if(!name)throw new Error("Customer name is required.");
  const {error}=await client.from("customers").insert({business_id:businessId,name,phone:phone||null,email:email||null,notes:notes||null});if(error)throw new Error("Customer could not be saved: "+error.message);redirect("/customers");
 }
 async function recordPayment(formData:FormData){
  "use server";const client=await createClient();const {data:auth}=await client.auth.getClaims();const uid=auth?.claims?.sub;if(!uid)redirect("/login");
  const {data:m}=await client.from("business_members").select("role").eq("business_id",businessId).eq("user_id",uid).single();
  if(!m||!["owner","manager","cashier"].includes(m.role))throw new Error("You cannot record repayments.");
  const debtId=String(formData.get("debt_id")||"");const enteredAmount=Number(formData.get("amount"));const amount=convertToNgn(enteredAmount,exchangeRate);const method=String(formData.get("payment_method")||"cash");const note=String(formData.get("note")||"");
  if(!debtId||!Number.isFinite(enteredAmount)||enteredAmount<=0)throw new Error("Enter a valid repayment amount.");
  const {error}=await client.rpc("record_debt_payment",{p_business_id:businessId,p_debt_id:debtId,p_amount:amount,p_payment_method:method,p_note:note});
  if(error)throw new Error("Repayment could not be recorded: "+error.message);redirect("/customers");
 }
 const money=(v:number|string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:business?.currency_code||"NGN",maximumFractionDigits:2}).format(Number(v||0)*exchangeRate);
 const openDebts=debtRows.filter(d=>["open","partially_paid"].includes(d.status));
 const outstanding=openDebts.reduce((s,d)=>s+Number(d.balance||0),0);
 return <main className="products-page"><header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{business?.name}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><span className="current">Customers</span><Link href="/expenses">Expenses</Link><Link href="/reports">Reports</Link></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
 <section className="products-content"><div className="products-title-row"><div><p className="eyebrow">CUSTOMER RELATIONSHIPS</p><h1>Customers &amp; debts</h1><p className="muted">Manage customer details and track outstanding balances.</p></div><span className="sale-count">{customers?.length||0} customers</span></div>
 <div className="report-grid"><article className="report-card"><span>Total customers</span><strong>{customers?.length||0}</strong><small>Saved in this business</small></article><article className="report-card"><span>Open debt accounts</span><strong>{openDebts.length}</strong><small>Unpaid or partly paid</small></article><article className="report-card"><span>Outstanding balance</span><strong>{money(outstanding)}</strong><small>Remaining customer receivables</small></article></div>
 {canManage&&<section className="inventory-card"><div className="inventory-card-heading"><div><h2>Add customer</h2><p>Save contact details for sales and credit tracking.</p></div></div><form action={addCustomer} className="product-form"><label>Customer name<input name="name" required maxLength={160} placeholder="Full name or business name"/></label><label>Phone<input name="phone" type="tel" placeholder="Phone number"/></label><label>Email<input name="email" type="email" placeholder="Email address"/></label><label>Notes<input name="notes" maxLength={500} placeholder="Optional notes"/></label><div className="form-actions"><button className="primary-button">Save customer</button></div></form></section>}
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Customer directory</h2><p>Customer contact information</p></div></div><div className="product-table-wrap"><table className="product-table"><thead><tr><th>CUSTOMER</th><th>PHONE</th><th>EMAIL</th><th>ADDED</th></tr></thead><tbody>{(customers||[]).map(c=><tr key={c.id}><td><b>{c.name}</b></td><td>{c.phone||"—"}</td><td>{c.email||"—"}</td><td>{new Date(c.created_at).toLocaleDateString("en-NG")}</td></tr>)}{!customers?.length&&<tr><td colSpan={4} className="empty-products">No customers added yet.</td></tr>}</tbody></table></div></section>
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Customer debts</h2><p>Track balances and record repayments in {business?.currency_code||"NGN"}.</p></div></div><div className="product-table-wrap"><table className="product-table"><thead><tr><th>CUSTOMER</th><th>ORIGINAL</th><th>BALANCE</th><th>DUE DATE</th><th>STATUS</th><th>RECORD PAYMENT</th></tr></thead><tbody>{debtRows.map(d=><tr key={d.id}><td><b>{Array.isArray(d.customers)?d.customers[0]?.name:d.customers?.name||"Customer"}</b></td><td>{money(d.original_amount)}</td><td><b>{money(d.balance)}</b></td><td>{d.due_date||"—"}</td><td><span className="sale-count">{d.status}</span></td><td>{canManage&&["open","partially_paid"].includes(d.status)?<form action={recordPayment} className="debt-payment-form"><input type="hidden" name="debt_id" value={d.id}/><input name="amount" type="number" min="0.01" max={Number(d.balance)*exchangeRate} step="0.01" required placeholder={"Amount ("+(business?.currency_code||"NGN")+")"}/><select name="payment_method" defaultValue="cash"><option value="cash">Cash</option><option value="transfer">Transfer</option><option value="card">Card</option><option value="other">Other</option></select><input name="note" placeholder="Note (optional)"/><button className="primary-button">Record</button></form>: "—"}</td></tr>)}{!debts?.length&&<tr><td colSpan={6} className="empty-products">No customer debts recorded yet. Credit sales appear here automatically.</td></tr>}</tbody></table></div></section>
 <p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
 </section></main>;
}
