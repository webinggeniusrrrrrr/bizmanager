import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const currencies = ["NGN", "USD", "GBP", "EUR", "CAD", "GHS", "KES", "ZAR"];
const timezones = ["Africa/Lagos", "Africa/Accra", "Africa/Nairobi", "Africa/Johannesburg", "Europe/London", "America/New_York", "UTC"];

export default async function BusinessSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (authError || !userId) redirect("/login");

  const { data: member } = await supabase.from("business_members").select("business_id,role").eq("user_id", userId).limit(1).single();
  if (!member) redirect("/setup");
  const businessId = member.business_id as string;
  const canEdit = ["owner", "manager"].includes(member.role);
  const { data: business, error } = await supabase.from("businesses")
    .select("name,category,currency_code,timezone,phone,email,address,logo_url,receipt_footer,receipt_show_phone,receipt_show_address,receipt_show_email")
    .eq("id", businessId).single();
  if (error || !business) throw new Error("Business settings could not be loaded.");

  async function saveBusiness(formData: FormData) {
    "use server";
    const client = await createClient();
    const { data: auth } = await client.auth.getClaims();
    const uid = auth?.claims?.sub;
    if (!uid) redirect("/login");
    const { data: current } = await client.from("business_members").select("role").eq("business_id", businessId).eq("user_id", uid).single();
    if (!current || !["owner", "manager"].includes(current.role)) throw new Error("Only an owner or manager can update business settings.");

    const name = String(formData.get("name") || "").trim();
    const category = String(formData.get("category") || "general");
    const currency = String(formData.get("currency_code") || "NGN");
    const timezone = String(formData.get("timezone") || "Africa/Lagos");
    const phone = String(formData.get("phone") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const address = String(formData.get("address") || "").trim();
    const logoFile = formData.get("logo_file");
    const footer = String(formData.get("receipt_footer") || "").trim();
    if (!name || name.length > 120) throw new Error("Enter a business name up to 120 characters.");
    if (!currencies.includes(currency)) throw new Error("Choose a supported currency.");
    if (!timezones.includes(timezone)) throw new Error("Choose a supported time zone.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid business email.");
    if (footer.length > 240) throw new Error("Receipt footer must be 240 characters or fewer.");

    let logoUrl: string | null | undefined;
    if (logoFile instanceof File && logoFile.size > 0) {
      const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
      if (!allowedTypes.includes(logoFile.type)) throw new Error("Upload a PNG, JPG or WebP logo image.");
      if (logoFile.size > 2 * 1024 * 1024) throw new Error("Logo image must be 2MB or smaller.");
      const extension = logoFile.type === "image/png" ? "png" : logoFile.type === "image/webp" ? "webp" : "jpg";
      const objectPath = businessId + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await client.storage.from("business-logos").upload(objectPath, logoFile, {
        contentType: logoFile.type, cacheControl: "3600", upsert: false
      });
      if (uploadError) throw new Error("Logo upload failed: " + uploadError.message);
      logoUrl = client.storage.from("business-logos").getPublicUrl(objectPath).data.publicUrl;
    }
    if (footer.length > 240) throw new Error("Receipt footer must be 240 characters or fewer.");

    const updatePayload: Record<string, unknown> = {
      name, category, currency_code: currency, timezone,
      phone: phone || null, email: email || null, address: address || null,
      receipt_footer: footer, receipt_show_phone: formData.get("receipt_show_phone") === "on",
      receipt_show_address: formData.get("receipt_show_address") === "on",
      receipt_show_email: formData.get("receipt_show_email") === "on"
    };
    if (logoUrl !== undefined) updatePayload.logo_url = logoUrl;
    const { error: updateError } = await client.from("businesses").update(updatePayload).eq("id", businessId);
    if (updateError) throw new Error("Settings could not be saved: " + updateError.message);
    revalidatePath("/dashboard");
    revalidatePath("/settings/business");
    revalidatePath("/products");
    revalidatePath("/sales");
    revalidatePath("/expenses");
    revalidatePath("/customers");
    revalidatePath("/reports");
    redirect("/settings/business?saved=1");
  }

  return <main className="products-page">
    <header className="products-header">
      <Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{business.name}</small></span></Link>
      <nav><Link href="/dashboard">Overview</Link><Link href="/products">Products</Link><Link href="/sales">Sales</Link><Link href="/customers">Customers</Link><Link href="/expenses">Expenses</Link><Link href="/reports">Reports</Link><span className="current">Business settings</span></nav>
      <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
    </header>
    <section className="products-content settings-content">
      <div className="products-title-row"><div><p className="eyebrow">WORKSPACE CONFIGURATION</p><h1>Business settings</h1><p className="muted">Manage your business profile, regional preferences and receipt details.</p></div></div>
      {params.saved === "1" && <p className="form-success settings-success" role="status">Business settings saved successfully.</p>}
      {!canEdit && <p className="inventory-message">You can view these details, but only an owner or manager can edit them.</p>}
      <form action={saveBusiness} className="settings-form">
        <section className="inventory-card">
          <div className="inventory-card-heading"><div><h2>Business profile</h2><p>These details identify your business throughout BizManager.</p></div></div>
          <div className="settings-grid">
            <label>Business name<input name="name" required maxLength={120} defaultValue={business.name} disabled={!canEdit}/></label>
            <label>Business category<select name="category" defaultValue={business.category} disabled={!canEdit}><option value="general">General business</option><option value="retail">Retail / shop</option><option value="salon">Salon / barbershop</option><option value="restaurant">Restaurant / food</option><option value="fashion">Fashion / boutique</option><option value="services">Professional services</option><option value="other">Other</option></select></label>
            <label>Business phone<input name="phone" type="tel" maxLength={40} defaultValue={business.phone || ""} placeholder="+234..." disabled={!canEdit}/></label>
            <label>Business email<input name="email" type="email" maxLength={254} defaultValue={business.email || ""} placeholder="business@example.com" disabled={!canEdit}/></label>
            <label className="settings-wide">Business address<textarea name="address" rows={2} maxLength={500} defaultValue={business.address || ""} placeholder="Street, city, country" disabled={!canEdit}/></label>
            <div className="settings-wide">
              <label htmlFor="business-logo">Business logo</label>
              {business.logo_url && <div className="business-logo-preview"><img src={business.logo_url} alt="Current business logo" width="96" height="96" style={{objectFit:"contain",borderRadius:12}} /></div>}
              <input id="business-logo" name="logo_file" type="file" accept="image/png,image/jpeg,image/webp" disabled={!canEdit}/>
              <small>Upload a PNG, JPG or WebP image (maximum 2MB). Your logo will appear on business receipts. Leave this empty to keep the current logo.</small>
            </div>
          </div>
        </section>
        <section className="inventory-card">
          <div className="inventory-card-heading"><div><h2>Regional preferences</h2><p>NGN is the base currency. Choose the currency used to display converted prices and financial totals.</p></div></div>
          <div className="settings-grid">
            <label>Business currency<select name="currency_code" defaultValue={business.currency_code} disabled={!canEdit}>{currencies.map(c=><option key={c} value={c}>{c}</option>)}</select><small>All records are stored in NGN. Changing this setting converts displayed prices and financial totals using daily exchange rates. Rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</small></label>
            <label>Time zone<select name="timezone" defaultValue={business.timezone} disabled={!canEdit}>{timezones.map(t=><option key={t} value={t}>{t.replaceAll("_"," ")}</option>)}</select></label>
          </div>
        </section>
        <section className="inventory-card">
          <div className="inventory-card-heading"><div><h2>Receipt preferences</h2><p>Choose which business contact details appear on receipts.</p></div></div>
          <div className="receipt-options">
            <label><input type="checkbox" name="receipt_show_phone" defaultChecked={business.receipt_show_phone} disabled={!canEdit}/> Show business phone</label>
            <label><input type="checkbox" name="receipt_show_email" defaultChecked={business.receipt_show_email} disabled={!canEdit}/> Show business email</label>
            <label><input type="checkbox" name="receipt_show_address" defaultChecked={business.receipt_show_address} disabled={!canEdit}/> Show business address</label>
          </div>
          <label className="settings-footer-label">Receipt footer message<textarea name="receipt_footer" rows={2} maxLength={240} defaultValue={business.receipt_footer || ""} placeholder="Thank you for your business!" disabled={!canEdit}/><small>Up to 240 characters.</small></label>
        </section>
        {canEdit && <div className="settings-actions"><button className="primary-button">Save business settings</button></div>}
      </form>
      <p className="inventory-footnote">Only members of this business can access its settings. Owners and managers can make changes.</p>
    </section>
  </main>;
}
