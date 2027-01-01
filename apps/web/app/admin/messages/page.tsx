import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";
import BusinessMessages from "./business-messages";
export const dynamic="force-dynamic";
export default async function BusinessMessagesPage(){
 const auth=await createClient();const {data,error}=await auth.auth.getClaims();const email=String(data?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
 if(error||!data?.claims?.sub||!allowed.includes(email))redirect("/admin/login");
 const {data:businesses,error:businessError}=await createSubscriptionAdmin().from("businesses").select("id,name").order("name").limit(1000);
 if(businessError)throw new Error("Unable to load businesses.");
 return <BusinessMessages businesses={businesses||[]}/>;
}
