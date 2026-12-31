"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string; name: string; sku: string | null;
  purchase_price: number | string; selling_price: number | string;
  is_active: boolean; created_at: string; image_url: string | null;
};

type Props = {
  businessId: string; businessName: string; currencyCode: string; exchangeRate: number;
  role: string; initialProducts: Product[];
};

const money = (value: number | string, currency: string) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value || 0));

export default function ProductsClient({ businessId, businessName, currencyCode, exchangeRate, role, initialProducts }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [imageRemoved, setImageRemoved] = useState(false);
  const [scanningSku, setScanningSku] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const skuVideoRef = useRef<HTMLVideoElement | null>(null);
  const productFormRef = useRef<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", sku: "", purchase: "0", selling: "0" });
  useEffect(() => {
    if (!scanningSku) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    const start = async () => {
      try {
        const browser = window as unknown as {
          BarcodeDetector?: {
            new (options?: { formats: string[] }): {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
            };
            getSupportedFormats?: () => Promise<string[]>;
          };
        };
        if (!browser.BarcodeDetector) throw new Error("Barcode scanning is not supported by this browser. You can still type the SKU.");
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access is unavailable on this device.");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        const video = skuVideoRef.current;
        if (!video) throw new Error("Camera preview could not be started.");
        video.srcObject = stream;
        await video.play();
        // Request common retail, logistics and 2D formats supported by this browser.
        const supported = typeof browser.BarcodeDetector.getSupportedFormats === "function"
          ? await browser.BarcodeDetector.getSupportedFormats()
          : ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "codabar", "itf", "qr_code"];
        const preferredFormats = [
          "ean_13", "ean_8", "upc_a", "upc_e",
          "code_128", "code_39", "code_93", "codabar", "itf",
          "qr_code", "data_matrix", "pdf417", "aztec",
        ];
        const formats = preferredFormats.filter((format) => supported.includes(format));
        if (!formats.length) throw new Error("This browser does not support a compatible barcode format. Try Chrome on Android or enter the code manually.");
        const detector = new browser.BarcodeDetector({ formats });
        let detecting = false;
        timer = window.setInterval(async () => {
          if (detecting || stopped) return;
          detecting = true;
          try {
            const results = await detector.detect(video);
            const value = results.find((item) => item.rawValue?.trim())?.rawValue?.trim();
            if (value) {
              setForm((current) => ({ ...current, sku: value }));
              setScanMessage("Barcode captured successfully. The detected code has been added as the SKU.");
              setScanningSku(false);
            }
          } catch { /* Ignore frames that cannot be decoded. */ }
          finally { detecting = false; }
        }, 300);
      } catch (err) {
        setScanMessage(err instanceof Error ? err.message : "Unable to start the barcode scanner.");
        setScanningSku(false);
      }
    };
    void start();
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [scanningSku]);

  const canManage = role === "owner" || role === "manager";
  const filtered = products.filter((p) => `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    if (showForm && editingProduct) productFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showForm, editingProduct]);

  function startEdit(product: Product) {
    setEditingProduct(product);
    setForm({ name: product.name, sku: product.sku ?? "", purchase: String(Number(product.purchase_price) * exchangeRate), selling: String(Number(product.selling_price) * exchangeRate) });
    setImageFile(null); setImagePreview(product.image_url ?? ""); setImageRemoved(false); setShowForm(true); setError(""); setMessage("");
  }

  function chooseImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Choose a JPG, PNG or WEBP image."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Product image must be 5MB or smaller."); return; }
    setImageFile(file); setImagePreview(URL.createObjectURL(file)); setImageRemoved(false); setError("");
  }

  async function saveProductImage(productId: string) {
    if (!imageFile) return editingProduct?.image_url ?? null;
    const extension = imageFile.type === "image/png" ? "png" : imageFile.type === "image/webp" ? "webp" : "jpg";
    const path = businessId + "/" + productId + "." + extension;
    const { error: uploadError } = await supabase.storage.from("product-images").upload(path, imageFile, { upsert: true, contentType: imageFile.type });
    if (uploadError) throw uploadError;
    return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const name = form.name.trim();
    if (!name) { setError("Enter a product name."); setBusy(false); return; }
    const numbers = [form.purchase, form.selling].map(Number);
    if (numbers.some((n) => !Number.isFinite(n) || n < 0)) { setError("Prices must be zero or higher."); setBusy(false); return; }
    if (editingProduct) {
      const { error: updateError } = await supabase.from("products").update({ name, sku: form.sku.trim() || null, purchase_price: numbers[0] / exchangeRate, selling_price: numbers[1] / exchangeRate }).eq("id", editingProduct.id).eq("business_id", businessId);
      if (updateError) { setError(updateError.message); setBusy(false); return; }
      try {
        if (imageFile || imageRemoved) {
          const imageUrl = imageRemoved ? null : await saveProductImage(editingProduct.id);
          const { error: imageUpdateError } = await supabase.from("products").update({ image_url: imageUrl }).eq("id", editingProduct.id).eq("business_id", businessId);
          if (imageUpdateError) throw imageUpdateError;
        }
      } catch (err) { setError(err instanceof Error ? err.message : "Product saved, but image upload failed."); setBusy(false); return; }
      setMessage("Product updated successfully."); setEditingProduct(null); setImageFile(null); setImagePreview(""); setImageRemoved(false); setShowForm(false); router.refresh(); setBusy(false); return;
    }
    const { data: newProductId, error: saveError } = await supabase.rpc("create_product_with_stock", {
      p_business_id: businessId, p_name: name, p_sku: form.sku,
      p_unit: "unit", p_purchase_price: numbers[0] / exchangeRate, p_selling_price: numbers[1] / exchangeRate,
      p_stock_quantity: 0, p_low_stock_threshold: 0,
    });
    if (saveError) setError(saveError.message);
    else {
      try {
        if (imageFile && newProductId) {
          const imageUrl = await saveProductImage(newProductId);
          const { error: imageUpdateError } = await supabase.from("products").update({ image_url: imageUrl }).eq("id", newProductId).eq("business_id", businessId);
          if (imageUpdateError) throw imageUpdateError;
        }
      } catch (err) { setError(err instanceof Error ? err.message : "Product added, but image upload failed."); setBusy(false); router.refresh(); return; }
      setMessage("Product added successfully.");
      setForm({ name: "", sku: "", purchase: "0", selling: "0" });
      setImageFile(null); setImagePreview(""); setImageRemoved(false); setEditingProduct(null); setShowForm(false); router.refresh();
    }
    setBusy(false);
  }

  async function toggleActive(product: Product) {
    setBusy(true); setError(""); setMessage("");
    const { error: updateError } = await supabase.from("products")
      .update({ is_active: !product.is_active }).eq("id", product.id).eq("business_id", businessId);
    if (updateError) setError(updateError.message);
    else { setProducts((old) => old.map((p) => p.id === product.id ? { ...p, is_active: !p.is_active } : p)); setMessage("Product status updated."); }
    setBusy(false);
  }

  async function deleteProduct(product: Product) {
    if (product.is_active) {
      setError("Archive this product before deleting it.");
      return;
    }
    const confirmed = window.confirm(`Permanently delete "${product.name}"? This action cannot be undone.`);
    if (!confirmed) return;
    setBusy(true); setError(""); setMessage("");
    const { error: deleteError } = await supabase.from("products")
      .delete().eq("id", product.id).eq("business_id", businessId).eq("is_active", false);
    if (deleteError) {
      setError(deleteError.message);
    } else {
      setProducts((old) => old.filter((p) => p.id !== product.id));
      setMessage("Archived product deleted successfully.");
    }
    setBusy(false);
  }

  return <main className="products-page">
    <header className="products-header">
      <Link href="/dashboard" className="products-brand"><img className="brand-logo" src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{businessName}</small></span></Link>
      <nav><Link href="/dashboard">Overview</Link><span className="current">Products</span><Link href="/product-analysis">Product analysis</Link></nav>
      <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
    </header>
    <section className="products-content">
      <div className="products-title-row"><div><p className="eyebrow">PRODUCT MANAGEMENT</p><h1>Products</h1><p className="muted">Manage your product names, images and prices. Prices are entered in {currencyCode} and stored in NGN.</p></div>
        {canManage && <button className="primary-button" onClick={() => setShowForm(!showForm)}>{showForm ? "Close form" : "+ Add product"}</button>}
      </div>
      <div className="inventory-stats">
        <div><span>All products</span><b>{products.length}</b></div>
        <div><span>Active products</span><b>{products.filter((p) => p.is_active).length}</b></div>
        
      </div>
      {error && <p className="inventory-message error">{error}</p>}
      {message && <p className="inventory-message success">{message}</p>}
      {showForm && canManage && <section ref={productFormRef} className="inventory-card" id="product-editor"><div className="inventory-card-heading"><h2>{editingProduct ? "Edit product" : "Add a product"}</h2><span>{editingProduct ? "Update product details" : "New product"}</span></div>
        <form className="product-form" onSubmit={addProduct}>
          <label>Product name<input required maxLength={160} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Classic T-shirt" /></label>
          <label>Product image (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => chooseImage(e.target.files?.[0])} /></label>
          {imagePreview && <div className="product-image-preview"><img src={imagePreview} alt="Product preview" /><button type="button" className="table-action" onClick={() => { setImageFile(null); setImagePreview(""); setImageRemoved(true); }}>Remove image</button></div>}
          <label>SKU (optional)<div className="sku-entry-row"><input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Scan or enter barcode" /><button type="button" className="secondary-button" onClick={() => { setScanMessage(""); setScanningSku((value) => !value); }}>{scanningSku ? "Stop scan" : "Scan barcode"}</button></div></label>
          {scanningSku && <div className="barcode-scanner sku-barcode-scanner"><video ref={skuVideoRef} muted playsInline /><p>Point your camera at the product barcode. It will fill the SKU automatically.</p></div>}
          {scanMessage && <p className="inventory-message">{scanMessage}</p>}
          <label>Cost price ({currencyCode})<input type="number" min="0" step="0.01" value={form.purchase} onChange={(e) => setForm({ ...form, purchase: e.target.value })} /></label>
          <label>Selling price ({currencyCode})<input type="number" min="0" step="0.01" value={form.selling} onChange={(e) => setForm({ ...form, selling: e.target.value })} /></label>
          <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? "Saving..." : editingProduct ? "Save changes" : "Save product"}</button>{editingProduct && <button type="button" className="secondary-button" onClick={() => { setEditingProduct(null); setImageFile(null); setImagePreview(""); setShowForm(false); }}>Cancel</button>}</div>
        </form>
      </section>}
      <section className="inventory-card product-list-card"><div className="inventory-card-heading"><div><h2>Product list</h2><p>Product names and prices</p></div><input className="product-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..." /></div>
        <div className="product-table-wrap"><table className="product-table"><thead><tr><th>PRODUCT</th><th>COST</th><th>SELLING PRICE</th><th>STATUS</th>{canManage && <th>ACTION</th>}</tr></thead>
          <tbody>{filtered.map((p) => <tr key={p.id}><td><div className="product-cell">{p.image_url ? <img className="product-thumb" src={p.image_url} alt="" /> : <span className="product-thumb-placeholder">IMG</span>}<div><b>{p.name}</b><small>{p.sku || "No SKU"}</small></div></div></td><td>{money(Number(p.purchase_price) * exchangeRate, currencyCode)}</td><td>{money(Number(p.selling_price) * exchangeRate, currencyCode)}</td><td><span className={p.is_active ? "product-status active" : "product-status inactive"}>{p.is_active ? "Active" : "Archived"}</span></td>{canManage && <td><div className="product-actions"><button type="button" className="table-action" disabled={busy} onClick={() => startEdit(p)} aria-label={`Edit ${p.name}`}>Edit</button><button type="button" className="table-action" disabled={busy} onClick={() => toggleActive(p)}>{p.is_active ? "Archive" : "Restore"}</button><button type="button" className="table-action" disabled={busy || p.is_active} onClick={() => deleteProduct(p)} title={p.is_active ? "Archive this product before deleting it" : "Permanently delete this archived product"}>Delete</button></div></td>}</tr>)}
          {filtered.length === 0 && <tr><td colSpan={canManage ? 5 : 4} className="empty-products">{products.length ? "No products match your search." : "No products yet. Add your first product to start selling."}</td></tr>}</tbody>
        </table></div>
      </section>
      <p className="inventory-footnote">Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Exchange Rate API</a>.</p>
    </section>
  </main>;
}
