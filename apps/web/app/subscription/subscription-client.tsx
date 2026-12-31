"use client";

import { useEffect, useState } from "react";

type Props = {
  plan: string;
  status: string;
  periodEnd: string | null;
  isOwner: boolean;
};

export default function SubscriptionClient({ plan, status, periodEnd, isOwner }: Props) {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference) return;
    let cancelled = false;
    (async () => {
      setBusy("verify");
      try {
        const response = await fetch("/api/subscriptions/verify", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Payment verification failed.");
        if (!cancelled) {
          setNotice(result.message || "Payment verified.");
          window.history.replaceState({}, "", "/subscription");
          window.location.reload();
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Payment verification failed.");
      } finally {
        if (!cancelled) setBusy("");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function choose(planCode: "professional" | "business_plus") {
    setBusy(planCode); setError(""); setNotice("");
    try {
      const response = await fetch("/api/subscriptions/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planCode })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start payment.");
      window.location.assign(result.authorizationUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start payment.");
      setBusy("");
    }
  }

  return <div className="subscription-wrap">
    <div className="subscription-current">
      <div><p className="eyebrow">CURRENT SUBSCRIPTION</p><h2>{plan === "professional" ? "Professional" : plan === "business_plus" ? "Business Plus" : "Starter"} plan</h2>
      <p className="muted">Status: <b>{status}</b>{periodEnd ? " · Renews/expires " + new Date(periodEnd).toLocaleDateString("en-NG", {day:"numeric",month:"long",year:"numeric"}) : ""}</p></div>
      <span className="subscription-current-pill">{plan === "starter" ? "FREE" : "PAID PLAN"}</span>
    </div>
    {notice && <p className="form-success" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="subscription-plan-grid">
      <article className="subscription-plan-card">
        <p className="eyebrow">STARTER</p><h2>Free</h2><p className="muted">For a small business getting started.</p>
        <ul><li>Up to 50 products</li><li>One business owner</li><li>No additional staff accounts</li><li>Basic sales and payment slips</li></ul>
        <button className="secondary-button" disabled>Included plan</button>
      </article>
      <article className="subscription-plan-card subscription-plan-featured">
        <p className="eyebrow">PROFESSIONAL</p><h2>₦10,000 <small>/ 30 days</small></h2><p className="muted">For growing teams and daily operations.</p>
        <ul><li>Higher product and staff limits</li><li>Advanced business tools</li><li>Owner subscription covers invited staff</li><li>Priority feature access</li></ul>
        <button className="primary-button" disabled={!isOwner || !!busy} onClick={() => choose("professional")}>{busy === "professional" ? "Connecting to Paystack…" : "Choose Professional"}</button>
      </article>
      <article className="subscription-plan-card">
        <p className="eyebrow">BUSINESS PLUS</p><h2>₦15,000 <small>/ 30 days</small></h2><p className="muted">For businesses that need the full toolkit.</p>
        <ul><li>Highest product and staff limits</li><li>All advanced business tools</li><li>Owner subscription covers invited staff</li><li>Priority feature access</li></ul>
        <button className="primary-button" disabled={!isOwner || !!busy} onClick={() => choose("business_plus")}>{busy === "business_plus" ? "Connecting to Paystack…" : "Choose Business Plus"}</button>
      </article>
    </div>
    {!isOwner && <p className="inventory-message">Only the business owner can purchase or change a subscription.</p>}
    <p className="subscription-note">Payments are processed securely by Paystack. A successful payment activates the selected plan for 30 days. This billing setup currently supports one-time renewals; automatic recurring billing is not enabled.</p>
  </div>;
}
