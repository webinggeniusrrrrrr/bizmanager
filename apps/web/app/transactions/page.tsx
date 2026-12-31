import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TransactionsClient from "./transactions-client";

export default async function TransactionsPage() {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (error || !userId) redirect("/login");
  const { data: membership } = await supabase.from("business_members")
    .select("business_id, role").eq("user_id", userId).limit(1).single();
  if (!membership) redirect("/setup");
  const [{ data: business, error: businessError }, { data: sales, error: salesError }] = await Promise.all([
    supabase.from("businesses").select("name,currency_code,phone,email,address,logo_url,receipt_footer,receipt_show_phone,receipt_show_address,receipt_show_email").eq("id", membership.business_id).single(),
    supabase.from("sales").select("id,receipt_number,status,payment_method,subtotal,discount,total,amount_paid,sold_at,customers(name,phone),sale_items(item_name,quantity,line_total)").eq("business_id", membership.business_id).order("sold_at", { ascending: false }).limit(1000)
  ]);
  if (businessError || !business || salesError) throw new Error("Transaction history could not be loaded.");
  return <TransactionsClient businessName={business.name} currencyCode={business.currency_code || "NGN"} businessProfile={{phone:business.phone,email:business.email,address:business.address,logoUrl:business.logo_url,receiptFooter:business.receipt_footer,showPhone:business.receipt_show_phone,showEmail:business.receipt_show_email,showAddress:business.receipt_show_address}} initialSales={sales || []} />;
}
