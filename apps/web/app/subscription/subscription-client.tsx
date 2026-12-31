"use client";

import { useEffect, useState } from "react";

type Props = {
  status: string;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  isOwner: boolean;
};

export default function SubscriptionClient({
  status, trialStartedAt, trialEndsAt, periodStart, periodEnd, isOwner
}: Props) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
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
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function subscribe() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/subscriptions/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start payment.");
      window.location.assign(result.authorizationUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start payment.");
      setBusy(false);
    }
  }

  const dateTime = (value: string | null) => value
    ? new Date(value).toLocaleString("en-NG", {
        timeZone: "Africa/Lagos", weekday: "long", day: "numeric",
        month: "long", year: "numeric", hour: "numeric", minute: "2-digit"
      })
    : "Not available";

  const isTrial = status === "trialing" && !!trialEndsAt && new Date(trialEndsAt).getTime() > Date.now();
  const isActive = status === "active" && !!periodEnd && new Date(periodEnd).getTime() > Date.now();

  return <div className="subscription-wrap">
    <div className="subscription-current">
      <div>
        <p className="eyebrow">SUBSCRIPTION STATUS</p>
        <h2>{isTrial ? "Free 7-day trial" : isActive ? "Subscription active" : "Subscription required"}</h2>
        <p className="muted">
          {isTrial ? "Your free trial expires on " + dateTime(trialEndsAt) :
            isActive ? "Your paid subscription expires on " + dateTime(periodEnd) :
            "Your access is paused until the business subscription is renewed."}
        </p>
      </div>
      <span className="subscription-current-pill">{isTrial ? "FREE TRIAL" : isActive ? "ACTIVE" : "INACTIVE"}</span>
    </div>

    <section className="subscription-plan-card" aria-label="Subscription dates">
      <p className="eyebrow">YOUR SUBSCRIPTION DATES</p>
      <div className="subscription-date-list">
        {trialStartedAt && <div><span>Free trial started</span><strong>{dateTime(trialStartedAt)}</strong></div>}
        {trialEndsAt && <div><span>Free trial expires</span><strong>{dateTime(trialEndsAt)}</strong></div>}
        {periodStart && <div><span>Paid subscription started</span><strong>{dateTime(periodStart)}</strong></div>}
        {periodEnd && <div><span>Paid subscription expires</span><strong>{dateTime(periodEnd)}</strong></div>}
        {!trialStartedAt && !trialEndsAt && !periodStart && !periodEnd &&
          <p className="muted">Subscription dates will appear here when your business trial or paid subscription begins.</p>}
      </div>
    </section>

    {notice && <p className="form-success" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}

    <div className="subscription-plan-grid">
      <article className="subscription-plan-card subscription-plan-featured">
        <p className="eyebrow">BIZMANAGER FULL ACCESS</p>
        <h2>₦15,000 <small>/ 30 days</small></h2>
        <p className="muted">One plan with the complete BizManager toolkit for your business.</p>
        <ul>
          <li>Access to all available business features</li>
          <li>One subscription covers the owner and invited staff</li>
          <li>Product, stock, sales and business analysis tools</li>
          <li>30 days of access after each successful payment</li>
          <li>Secure payment verification through Paystack</li>
        </ul>
        <button className="primary-button" disabled={!isOwner || busy} onClick={subscribe}>
          {busy ? "Connecting to Paystack…" : isActive ? "Renew for ₦15,000" : "Subscribe for ₦15,000"}
        </button>
      </article>
    </div>
    {!isOwner && <p className="inventory-message">Only the business owner can purchase or renew the subscription. Ask the owner to complete payment.</p>}
    <p className="subscription-note">New business workspaces receive a 7-day free trial. After the trial, a successful ₦15,000 payment activates the workspace for 30 days. Renewals are one-time payments, not automatic recurring charges.</p>
  </div>;
}
