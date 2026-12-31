import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getNgnExchangeRate } from "@/lib/currency";
import PaymentSlipsClient from "./invoices-client";

export default async function PaymentSlipsPage() {
 const supabase=await createClient();
 const {data:claims,error}=await supabase.auth.getClaims();
 const userId=claims?.claims?.sub;
 if(error||!userId) redirect("/login");
 const {data:member}=await supabase.from("business_members").select("business_id,role").eq("user_id",userId).limit(1).single();
 if(!member) redirect("/setup");
 if(!["owner","manager","cashier"].includes(member.role)) return <main className="products-page"><section className="products-content"><h1>Payment slips</h1><p className="muted">You do not have permission to access payment slips.</p><Link href="/dashboard" className="secondary-button">Back to dashboard</Link></section></main>;
 const [{data:business},{data:products,error:productError},{data:slips,error:slipError}]=await Promise.all([
  supabase.from("businesses").select("name,currency_code,phone,address,logo_url,receipt_show_phone,receipt_show_address").eq("id",member.business_id).single(),
  supabase.from("products").select("id,name,sku,unit,selling_price,stock_quantity").eq("business_id",member.business_id).eq("is_active",true).order("name"),
  supabase.from("payment_slips").select("id,slip_code,items,subtotal,total,status,created_at,expires_at").eq("business_id",member.business_id).order("created_at",{ascending:false}).limit(100)
 ]);
 if(!business||productError||slipError) throw new Error("Payment slip workspace could not be loaded.");
 const exchangeRate=await getNgnExchangeRate(business.currency_code||"NGN");
 return <PaymentSlipsClient businessId={member.business_id} businessName={business.name} currencyCode={business.currency_code||"NGN"} exchangeRate={exchangeRate} businessProfile={{phone:business.phone,address:business.address,logoUrl:business.logo_url,showPhone:business.receipt_show_phone,showAddress:business.receipt_show_address}} products={products||[]} initialSlips={slips||[]}/>;
}
