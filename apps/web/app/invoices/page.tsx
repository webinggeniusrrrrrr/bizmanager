import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getNgnExchangeRate } from "@/lib/currency";
import InvoicesClient from "./invoices-client";

export default async function InvoicesPage() {
  const supabase = await createClient();
  const { data: claims, error } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (error || !userId) redirect("/login");
  const { data: member } = await supabase.from("business_members")
    .select("business_id, role").eq("user_id", userId).limit(1).single();
  if (!member) redirect("/setup");
  if (!["owner", "manager", "cashier"].includes(member.role)) {
    return <main className="products-page"><section className="products-content"><h1>Invoices</h1><p className="muted">You do not have permission to view invoices.</p><Link href="/dashboard" className="secondary-button">Back to dashboard</Link></section></main>;
  }
  const [{ data: business }, { data: products, error: productsError }, { data: customers, error: customersError }, { data: invoices, error: invoicesError }] = await Promise.all([
    supabase.from("businesses").select("name,currency_code,phone,address,logo_url").eq("id", member.business_id).single(),
    supabase.from("products").select("id,name,sku,unit,selling_price,is_active").eq("business_id", member.business_id).eq("is_active", true).order("name"),
    supabase.from("customers").select("id,name,phone,email").eq("business_id", member.business_id).order("name"),
    supabase.from("invoices").select("*").eq("business_id", member.business_id).order("created_at", { ascending: false }).limit(100)
  ]);
  if (!business || productsError || customersError || invoicesError) throw new Error("Invoice workspace could not be loaded.");
  const exchangeRate = await getNgnExchangeRate(business.currency_code || "NGN");
  return <InvoicesClient businessId={member.business_id} businessName={business.name} currencyCode={business.currency_code || "NGN"} exchangeRate={exchangeRate} businessProfile={{phone:business.phone,address:business.address,logoUrl:business.logo_url}} products={products || []} customers={customers || []} initialInvoices={invoices || []} userId={userId} />;
}
