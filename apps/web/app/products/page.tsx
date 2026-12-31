import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProductsClient from "./products-client";
import { getNgnExchangeRate } from "@/lib/currency";

export default async function ProductsPage() {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (error || !userId) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("business_members").select("business_id, role").eq("user_id", userId).limit(1).single();
  if (membershipError || !membership) redirect("/setup");

  const { data: business, error: businessError } = await supabase
    .from("businesses").select("name, currency_code").eq("id", membership.business_id).single();
  if (businessError || !business) throw new Error("Business workspace could not be loaded.");

  const exchangeRate = await getNgnExchangeRate(business.currency_code || "NGN");

  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, name, sku, unit, purchase_price, selling_price, stock_quantity, low_stock_threshold, is_active, created_at, image_url")
    .eq("business_id", membership.business_id)
    .order("name");
  if (productsError) throw new Error("Products could not be loaded.");

  return <ProductsClient
    businessId={membership.business_id}
    businessName={business.name}
    currencyCode={business.currency_code}
    exchangeRate={exchangeRate}
    role={membership.role}
    initialProducts={products ?? []}
  />;
}
