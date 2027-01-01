import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";
export const dynamic = "force-dynamic";
async function isAdmin() {
 const client=await createClient(); const {data,error}=await client.auth.getClaims();
 const email=String(data?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
 return !error && !!data?.claims?.sub && !!email && allowed.includes(email);
}
export async function GET() {
 if(!await isAdmin()) return NextResponse.json({error:"Unauthorized"},{status:401});
 const admin=createSubscriptionAdmin();
 const [{data:businesses,error:businessError},{data:messages,error:messageError}]=await Promise.all([
  admin.from("businesses").select("id,name").order("name").limit(1000),
  admin.from("business_notifications").select("id,business_id,title,message,created_at").order("created_at",{ascending:false}).limit(30)
 ]);
 if(businessError||messageError) return NextResponse.json({error:"Could not load business messages."},{status:500});
 return NextResponse.json({businesses:businesses||[],messages:messages||[]});
}
export async function POST(request:Request) {
 if(!await isAdmin()) return NextResponse.json({error:"Unauthorized"},{status:401});
 try {
  const body=await request.json(); const title=String(body.title||"").trim(); const message=String(body.message||"").trim();
  const businessId=body.businessId==="all"?"all":String(body.businessId||"");
  if(title.length<1||title.length>120||message.length<1||message.length>2000||!businessId) return NextResponse.json({error:"Enter a title, message and recipient."},{status:400});
  const admin=createSubscriptionAdmin(); let ids:string[]=[];
  if(businessId==="all") {
   const {data,error}=await admin.from("businesses").select("id");
   if(error) return NextResponse.json({error:"Could not find businesses."},{status:500});
   ids=(data||[]).map((x:any)=>String(x.id));
  } else {
   const {data,error}=await admin.from("businesses").select("id").eq("id",businessId).maybeSingle();
   if(error||!data) return NextResponse.json({error:"Business not found."},{status:404});
   ids=[String(data.id)];
  }
  if(!ids.length) return NextResponse.json({error:"There are no businesses to notify."},{status:400});
  const {data:claims}=await (await createClient()).auth.getClaims();
  const rows=ids.map(id=>({business_id:id,title,message,created_by:String(claims?.claims?.email||"admin")}));
  const {error}=await admin.from("business_notifications").insert(rows);
  if(error) return NextResponse.json({error:"Could not send the notification."},{status:500});
  return NextResponse.json({success:true,sent:rows.length});
 } catch { return NextResponse.json({error:"Invalid request."},{status:400}); }
}
