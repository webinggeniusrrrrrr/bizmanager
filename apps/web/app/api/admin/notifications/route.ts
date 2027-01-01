import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const dynamic = "force-dynamic";
async function isAdmin() {
 const authClient = await createClient();
 const {data,error}=await authClient.auth.getClaims();
 const email=String(data?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
 return !error && !!data?.claims?.sub && !!email && allowed.includes(email);
}
export async function GET() {
 if(!await isAdmin()) return NextResponse.json({error:"Unauthorized"},{status:401});
 const admin=createSubscriptionAdmin();
 const {error:scanError}=await admin.rpc("generate_admin_expiry_notifications");
 if(scanError) return NextResponse.json({error:"Could not check subscription expirations."},{status:500});
 const {data,error}=await admin.from("admin_notifications")
  .select("id,event_type,title,message,business_id,subscription_id,created_at,read_at")
  .order("created_at",{ascending:false}).limit(60);
 if(error) return NextResponse.json({error:"Could not load admin notifications."},{status:500});
 return NextResponse.json({notifications:data||[]});
}
export async function PATCH(request:Request) {
 if(!await isAdmin()) return NextResponse.json({error:"Unauthorized"},{status:401});
 try {
  const body=await request.json();
  const admin=createSubscriptionAdmin();
  let query=admin.from("admin_notifications").update({read_at:new Date().toISOString()}).is("read_at",null);
  if(typeof body.id==="string" && body.id) query=query.eq("id",body.id);
  else if(body.all!==true) return NextResponse.json({error:"A notification id or all=true is required."},{status:400});
  const {error}=await query;
  if(error) return NextResponse.json({error:"Could not update notification."},{status:500});
  return NextResponse.json({success:true});
 } catch { return NextResponse.json({error:"Invalid request."},{status:400}); }
}
