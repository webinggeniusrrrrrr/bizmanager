import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { convertToNgn, getNgnExchangeRate } from "@/lib/currency";

export default async function ExpensesPage(){
 const supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims(); const userId=claims?.claims?.sub;
 if(!userId)redirect("/login");
 const {data:members}=await supabase.from("business_members").select("business_id,role").eq("user_id",userId).limit(1);
 if(!members?.length)redirect("/setup");
 const businessId=members[0].business_id as string; const role=members[0].role as string;
 const {data:business}=await supabase.from("businesses").select("name,currency_code").eq("id",businessId).single();
 const exchangeRate=await getNgnExchangeRate(business?.currency_code||"NGN");
 const canManage=["owner","manager"].includes(role); const {data:expenses,error}=canManage?await supabase.from("expenses").select("id,category,description,amount,payment_method,expense_date").eq("business_id",businessId).order("expense_date",{ascending:false}).limit(100):{data:[],error:null};
 if(error)throw new Error("Unable to load expenses.");
 async function addExpense(formData:FormData){
  "use server";
  const client=await createClient(); const {data:auth}=await client.auth.getClaims(); const uid=auth?.claims?.sub;
  if(!uid)redirect("/login");
  const {data:member}=await client.from("business_members").select("business_id,role").eq("user_id",uid).eq("business_id",businessId).single();
  if(!member||!["owner","manager"].includes(member.role))throw new Error("Only owners and managers can record expenses.");
  const category=String(formData.get("category")||"").trim(); const description=String(formData.get("description")||"").trim();
  const enteredAmount=Number(formData.get("amount")); const amount=convertToNgn(enteredAmount,exchangeRate); const method=String(formData.get("payment_method")||"cash"); const date=String(formData.get("expense_date")||"");
  if(!category||!description||!Number.isFinite(enteredAmount)||enteredAmount<=0||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("Enter valid expense details.");
  const {error:saveError}=await client.from("expenses").insert({business_id:businessId,category,description,amount,payment_method:method,expense_date:date,recorded_by:uid});
  if(saveError)throw new Error("Expense could not be saved: "+saveError.message);
  redirect("/expenses");
 }
 const money=(n:number|string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:business?.currency_code||"NGN",maximumFractionDigits:2}).format(Number(n||0)*exchangeRate);
 return <main className="products-page"><header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{business?.name}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><span className="current">Expenses</span><Link href="/reports">Reports</Link></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
 <section className="products-content"><div className="products-title-row"><div><p className="eyebrow">COST MANAGEMENT</p><h1>Expenses</h1><p className="muted">Record and review business operating costs. Amounts are entered in {business?.currency_code||"NGN"} and stored in NGN.</p></div><span className="sale-count">{expenses?.length||0} recent records</span></div>
 {canManage?<section className="inventory-card"><div className="inventory-card-heading"><div><h2>Record an expense</h2><p>Save a business cost with its category and payment details.</p></div></div><form action={addExpense} className="product-form">
 <label>Category<select name="category" required defaultValue="Supplies"><option>Supplies</option><option>Rent</option><option>Utilities</option><option>Transport</option><option>Salaries</option><option>Marketing</option><option>Maintenance</option><option>Internet</option><option>Other</option></select></label>
 <label>Description<input name="description" required maxLength={180} placeholder="e.g. Shop electricity bill"/></label>
 <label>Amount ({business?.currency_code||"NGN"})<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00"/></label>
 <label>Payment method<select name="payment_method" defaultValue="cash"><option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option></select></label>
 <label>Expense date<input name="expense_date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Lagos"})}/></label>
 <div className="form-actions"><button className="primary-button">Save expense</button></div></form></section>:<p className="inventory-message">Only business owners and managers can view or record expenses.</p>}
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Expense history</h2><p>Latest 100 recorded expenses</p></div></div><div className="product-table-wrap"><table className="product-table"><thead><tr><th>DATE</th><th>CATEGORY</th><th>DESCRIPTION</th><th>PAYMENT</th><th className="right">AMOUNT</th></tr></thead><tbody>{(expenses||[]).map(e=><tr key={e.id}><td>{e.expense_date}</td><td>{e.category}</td><td>{e.description}</td><td>{e.payment_method}</td><td className="right"><b>{money(e.amount)}</b></td></tr>)}{!expenses?.length&&<tr><td colSpan={5} className="empty-products">No expenses recorded yet.</td></tr>}</tbody></table></div></section><p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p></section></main>;
}
