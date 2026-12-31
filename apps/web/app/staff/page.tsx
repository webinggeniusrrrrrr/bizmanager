import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import CopyInviteLinkButton from "./copy-invite-link-button";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ invite?: string; email?: string }> }) {
 const params=await searchParams;
 const supabase=await createClient(); const {data:claims}=await supabase.auth.getClaims(); const userId=claims?.claims?.sub;
 if(!userId) redirect("/login");
 const {data:membership}=await supabase.from("business_members").select("business_id,role").eq("user_id",userId).limit(1).single();
 if(!membership) redirect("/setup");
 const businessId=membership.business_id as string; const isOwner=membership.role==="owner";
 const [{data:business},{data:members,error}]=await Promise.all([
  supabase.from("businesses").select("name").eq("id",businessId).single(),
  supabase.from("business_members").select("id,user_id,role,created_at").eq("business_id",businessId).order("created_at",{ascending:true})
 ]);
 if(error) throw new Error("Team members could not be loaded.");
 async function createInvitation(formData:FormData){
  "use server";
  const client=await createClient();
  const {data:auth}=await client.auth.getClaims();
  const uid=auth?.claims?.sub;
  if(!uid) redirect("/login");
  const {data:current}=await client.from("business_members").select("role").eq("business_id",businessId).eq("user_id",uid).single();
  if(current?.role!=="owner") throw new Error("Only the business owner can invite staff.");
  const email=String(formData.get("email")||"").trim().toLowerCase();
  const role=String(formData.get("role")||"staff");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if(!["manager","cashier","staff"].includes(role)) throw new Error("Choose a valid staff role.");
  const {data:token,error}=await client.rpc("create_business_invitation",{p_business_id:businessId,p_email:email,p_role:role});
  if(error) throw new Error(error.message);
  revalidatePath("/staff");
  redirect("/staff?invite="+encodeURIComponent(String(token))+"&email="+encodeURIComponent(email));
 }
 async function updateRole(formData:FormData){
  "use server"; const client=await createClient(); const {data:auth}=await client.auth.getClaims(); const uid=auth?.claims?.sub;if(!uid)redirect("/login");
  const {data:current}=await client.from("business_members").select("role").eq("business_id",businessId).eq("user_id",uid).single();
  if(current?.role!=="owner")throw new Error("Only the business owner can manage staff.");
  const {error}=await client.rpc("manage_business_member",{p_business_id:businessId,p_member_id:String(formData.get("member_id")||""),p_action:"change_role",p_role:String(formData.get("role")||"")});
  if(error)throw new Error(error.message);revalidatePath("/staff");redirect("/staff");
 }
 async function removeMember(formData:FormData){
  "use server"; const client=await createClient(); const {data:auth}=await client.auth.getClaims(); const uid=auth?.claims?.sub;if(!uid)redirect("/login");
  const {data:current}=await client.from("business_members").select("role").eq("business_id",businessId).eq("user_id",uid).single();
  if(current?.role!=="owner")throw new Error("Only the business owner can manage staff.");
  const {error}=await client.rpc("manage_business_member",{p_business_id:businessId,p_member_id:String(formData.get("member_id")||""),p_action:"remove",p_role:null});
  if(error)throw new Error(error.message);revalidatePath("/staff");redirect("/staff");
 }
 const count=(r:string)=>(members||[]).filter(m=>m.role===r).length;
 return <main className="products-page"><header className="products-header"><Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{business?.name}</small></span></Link><nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><Link href="/customers">Customers</Link><Link href="/expenses">Expenses</Link><Link href="/reports">Reports</Link><span className="current">Staff</span></nav><Link className="secondary-button" href="/dashboard">Back to dashboard</Link></header>
 <section className="products-content"><div className="products-title-row"><div><p className="eyebrow">TEAM ACCESS</p><h1>Staff management</h1><p className="muted">Review team membership and manage access to this business.</p></div><span className="sale-count">{members?.length||0} team members</span></div>
 <div className="report-grid"><article className="report-card"><span>Team members</span><strong>{members?.length||0}</strong><small>People with workspace access</small></article><article className="report-card"><span>Managers</span><strong>{count("manager")}</strong><small>Can manage daily operations</small></article><article className="report-card"><span>Cashiers &amp; staff</span><strong>{count("cashier")+count("staff")}</strong><small>Operational team roles</small></article></div>
 {!isOwner&&<div className="inventory-message">Only the business owner can change team roles or remove members. You can view the current team below.</div>}
 {isOwner&&<section className="inventory-card"><div className="inventory-card-heading"><div><h2>Invite a team member</h2><p>Create a secure, single-use invitation link valid for 7 days.</p></div></div><form action={createInvitation} className="product-form"><label>Email address<input type="email" name="email" required placeholder="teammate@example.com"/></label><label>Role<select name="role" defaultValue="staff"><option value="manager">Manager</option><option value="cashier">Cashier</option><option value="staff">Staff</option></select></label><div className="form-actions"><button className="primary-button">Create invitation</button></div></form></section>}
 {params.invite&&params.email&&<section className="inventory-card invitation-result"><div className="inventory-card-heading"><div><h2>Invitation link created</h2><p>Send this link to {params.email}. It expires in 7 days and can only be used once by that email address.</p></div></div><input readOnly value={"https://bizmanager-top-techs-projects-ccc53e10.vercel.app/i/"+params.invite}/><CopyInviteLinkButton link={"https://bizmanager-top-techs-projects-ccc53e10.vercel.app/i/"+params.invite}/><p className="inventory-footnote">The recipient must create or sign in to a BizManager account with the invited email address, then accept the invitation.</p></section>}
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Team directory</h2><p>Role changes take effect across the business workspace.</p></div></div><div className="product-table-wrap"><table className="product-table staff-table"><thead><tr><th>TEAM MEMBER</th><th>ROLE</th><th>JOINED</th>{isOwner&&<th>MANAGE ACCESS</th>}</tr></thead><tbody>{(members||[]).map(member=><tr key={member.id}><td><b>{member.user_id===userId?"You":"Team member"}</b><small className="staff-id">{member.user_id.slice(0,8)}…</small></td><td><span className={"product-status "+(member.role==="owner"?"active":"low")}>{member.role.charAt(0).toUpperCase()+member.role.slice(1)}</span></td><td>{new Date(member.created_at).toLocaleDateString("en-NG")}</td>{isOwner&&<td>{member.user_id===userId?<span className="muted">Your owner access</span>:<div className="staff-actions"><form action={updateRole}><input type="hidden" name="member_id" value={member.id}/><select name="role" defaultValue={member.role} aria-label="Staff role"><option value="manager">Manager</option><option value="cashier">Cashier</option><option value="staff">Staff</option><option value="owner">Owner</option></select><button className="table-action">Save role</button></form><form action={removeMember}><input type="hidden" name="member_id" value={member.id}/><button className="table-action staff-remove">Remove</button></form></div>}</td>}</tr>)}{!members?.length&&<tr><td colSpan={isOwner?4:3} className="empty-products">No team members found.</td></tr>}</tbody></table></div></section>
 <section className="inventory-card"><div className="inventory-card-heading"><div><h2>Role permissions</h2><p>What each role can do in BizManager.</p></div></div><div className="role-permission-grid"><div><b>Owner</b><p>Full access, including staff roles and business administration.</p></div><div><b>Manager</b><p>Manage products, sales, customers, expenses and reports.</p></div><div><b>Cashier</b><p>Handle checkout, customers and customer repayments.</p></div><div><b>Staff</b><p>Basic workspace membership; restricted from management actions.</p></div></div></section>
 <p className="inventory-footnote">Invitation links are single-use and expire after 7 days. The invited person must sign in with the verified email address the invitation was sent to.</p></section></main>;
}