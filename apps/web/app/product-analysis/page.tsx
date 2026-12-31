import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getNgnExchangeRate } from "@/lib/currency";
import ProductAnalysisClient from "./product-analysis-client";

export default async function ProductAnalysisPage(){
 const supabase=await createClient();
 const {data:claims,error}=await supabase.auth.getClaims();
 const userId=claims?.claims?.sub;
 if(error||!userId)redirect("/login");
 const {data:member,error:memberError}=await supabase.from("business_members").select("business_id").eq("user_id",userId).limit(1).single();
 if(memberError||!member)redirect("/setup");
 const {data:business,error:businessError}=await supabase.from("businesses").select("name,currency_code").eq("id",member.business_id).single();
 if(businessError||!business)throw new Error("Business workspace could not be loaded.");
 const now=new Date();
 const monthStart=new Date(now.getFullYear(),now.getMonth()-11,1).toISOString();
 const [{data:products,error:productsError},{data:sales,error:salesError},{data:items,error:itemsError}]=await Promise.all([
  supabase.from("products").select("id,name,sku,unit,stock_quantity,selling_price").eq("business_id",member.business_id).order("name"),
  supabase.from("sales").select("id,sold_at,status").eq("business_id",member.business_id).gte("sold_at",monthStart),
  supabase.from("sale_items").select("product_id,sale_id,quantity,unit_price,line_total,unit_cost").eq("business_id",member.business_id)
 ]);
 if(productsError||salesError||itemsError)throw new Error("Product analysis data could not be loaded.");
 const exchangeRate=await getNgnExchangeRate(business.currency_code||"NGN");
 return <ProductAnalysisClient businessName={business.name} currencyCode={business.currency_code||"NGN"} exchangeRate={exchangeRate} products={products||[]} sales={sales||[]} items={items||[]}/>;
}
