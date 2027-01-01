import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";
export const dynamic="force-dynamic";
async function getBusinessId() {
 const client=await createClient(); const {data,error}=await client.auth.getClaims();
 const userId=data?.claims?.sub;
 if(error||!userId) return null;
 const {data:membership,error:membershipError}=await client.from("business_members").select("business_id").eq("user_id",userId).limit(1).maybeSingle();
 if(membershipError||!membership?.business_id) return null;
 return String(membership.business_id);
}
export async function GET() {
 const businessId=await getBusinessId();
 if(!businessId) return NextResponse.json({error:"Unauthorized"},{status:401});
 const {data,error}=await createSubscriptionAdmin().from("business_notifications").select("id,title,message,created_at,read_at").eq("business_id",businessId).order("created_at",{ascending:false}).limit(40);
 if(error) return NextResponse.json({error:"Could not load notifications."},{status:500});
 return NextResponse.json({notifications:data||[]});
}
export async function PATCH(request:Request) {
 const businessId=await getBusinessId();
 if(!businessId) return NextResponse.json({error:"Unauthorized"},{status:401});
 try {
  const body=await request.json(); let query=createSubscriptionAdmin().from("business_notifications").update({read_at:new Date().toISOString()}).eq("business_id",businessId).is("read_at",null);
  if(typeof body.id==="string"&&body.id) query=query.eq("id",body.id);
  else if(body.all!==true) return NextResponse.json({error:"A notification id or all=true is required."},{status:400});
  const {error}=await query;
  if(error) return NextResponse.json({error:"Could not update notification."},{status:500});
  return NextResponse.json({success:true});
 } catch { return NextResponse.json({error:"Invalid request."},{status:400}); }
}
