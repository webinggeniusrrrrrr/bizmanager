import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SalesClient from "./sales-client";
import { getNgnExchangeRate } from "@/lib/currency";

export default async function SalesPage() {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (error || !userId) redirect("/login");
  const { data: membership } = await supabase.from("business_members")
    .select("business_id, role").eq("user_id", userId).limit(1).single();
  if (!membership) redirect("/setup");
  const { data: business } = await supabase.from("businesses")
    .select("name, currency_code, phone, address, logo_url, receipt_footer, receipt_show_phone, receipt_show_address").eq("id", membership.business_id).single();
  if (!business) throw new Error("Business workspace could not be loaded.");
  const exchangeRate = await getNgnExchangeRate(business.currency_code || "NGN");
  const [{ data: products, error: productError }, { data: customers, error: customerError }, { data: sales, error: salesError }] = await Promise.all([
    supabase.from("products").select("id,name,sku,unit,selling_price,stock_quantity,is_active").eq("business_id",membership.business_id).eq("is_active",true).order("name"),
    supabase.from("customers").select("id,name,phone").eq("business_id",membership.business_id).order("name"),
    supabase.from("sales").select("id,receipt_number,status,payment_method,subtotal,discount,total,amount_paid,sold_at,customers(name),sale_items(item_name,quantity,line_total)").eq("business_id",membership.business_id).order("sold_at",{ascending:false}).limit(50)
  ]);
  if (productError || customerError || salesError) throw new Error("Sales data could not be loaded.");
  return <SalesClient businessId={membership.business_id} businessName={business.name} currencyCode={business.currency_code} exchangeRate={exchangeRate} businessProfile={{ phone: business.phone, address: business.address, logoUrl: business.logo_url, receiptFooter: business.receipt_footer, showPhone: business.receipt_show_phone, showAddress: business.receipt_show_address }} role={membership.role} initialProducts={products ?? []} customers={customers ?? []} initialSales={sales ?? []} />;
}
