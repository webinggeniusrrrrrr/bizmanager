import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AIAssistantClient from "./ai-assistant-client";

export default async function AIAssistantPage() {
  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (error || !userId) redirect("/login");
  const { data: membership, error: memberError } = await supabase.from("business_members")
    .select("business_id,role").eq("user_id", userId).limit(1).single();
  if (memberError || !membership) redirect("/setup");
  const { data: business } = await supabase.from("businesses")
    .select("name").eq("id", membership.business_id).single();
  if (!business) throw new Error("Business workspace could not be loaded.");
  return <AIAssistantClient businessName={business.name} role={membership.role} />;
}
