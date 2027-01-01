import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const runtime="nodejs";
export const maxDuration=30;

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:auth,error}=await supabase.auth.getClaims();
 const email=String(auth?.claims?.email||"").trim().toLowerCase();
 const allowed=(process.env.ADMIN_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);
 if(error||!auth?.claims?.sub||!email||!allowed.includes(email)) return NextResponse.json({error:"Not authorized."},{status:403});
 const origin=request.headers.get("origin");
 if(origin&&origin!==new URL(request.url).origin) return NextResponse.json({error:"Invalid request origin."},{status:403});
 const key=process.env.OPENROUTER_API_KEY;
 if(!key) return NextResponse.json({error:"Admin AI is not configured yet. Add OPENROUTER_API_KEY to the Vercel environment variables."},{status:503});
 let body:{message?:string};
 try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request."},{status:400})}
 const question=String(body.message||"").trim().slice(0,1200);
 if(!question)return NextResponse.json({error:"Enter a question first."},{status:400});
 const admin=createSubscriptionAdmin();
 const [businesses,subs,payments]=await Promise.all([
  admin.from("businesses").select("id,name,created_at").order("created_at",{ascending:false}).limit(500),
  admin.from("business_subscriptions").select("business_id,status,plan_code,current_period_end,trial_ends_at").limit(500),
  admin.from("subscription_payments").select("amount_kobo,currency,status,created_at,paid_at").order("created_at",{ascending:false}).limit(500)
 ]);
 if(businesses.error||subs.error||payments.error)return NextResponse.json({error:"Platform records could not be loaded."},{status:500});
 const paid=(payments.data||[]).filter(x=>x.status==="success");
 const summary={
  registeredBusinesses:(businesses.data||[]).length,
  subscriptionStatuses:(subs.data||[]).reduce((a,x)=>({...a,[x.status]:(a[x.status]||0)+1}),{} as Record<string,number>),
  successfulPayments:paid.length,
  successfulPaymentValueNaira:paid.reduce((n,x)=>n+Number(x.amount_kobo||0),0)/100,
  recentBusinesses:(businesses.data||[]).slice(0,20),
  recentPayments:paid.slice(0,30).map(x=>({amountNaira:Number(x.amount_kobo||0)/100,createdAt:x.paid_at||x.created_at,currency:x.currency}))
 };
 const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","HTTP-Referer":process.env.NEXT_PUBLIC_SITE_URL||new URL(request.url).origin,"X-Title":"BizManager Admin AI"},body:JSON.stringify({model:process.env.OPENROUTER_ADMIN_MODEL||"openai/gpt-4o-mini",temperature:0.2,max_tokens:700,messages:[{role:"system",content:"You are the BizManager platform administrator's analytical assistant. Answer only from the supplied platform snapshot. State when data is limited to the latest 500 records. Never claim to have performed actions, changed accounts, sent reminders, or created backups. Do not reveal credentials or secrets. Be concise and use NGN for naira values."},{role:"user",content:"Platform snapshot (JSON): "+JSON.stringify(summary)+"\n\nAdministrator question: "+question}]})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)return NextResponse.json({error:String(result?.error?.message||"The AI provider request failed.")},{status:502});
 const answer=result?.choices?.[0]?.message?.content;
 if(typeof answer!=="string"||!answer.trim())return NextResponse.json({error:"The AI provider returned an empty response."},{status:502});
 return NextResponse.json({answer:answer.trim()});
}
