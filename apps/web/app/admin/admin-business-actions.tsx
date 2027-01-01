"use client";

import { useState } from "react";

type Props = { businessId: string; status: string };

export default function AdminBusinessActions({ businessId, status }: Props) {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function run(action: "activate" | "extend" | "suspend" | "delete") {
    const labels = {
      activate: "activate this business for 30 days",
      extend: "extend this business subscription by 30 days",
      suspend: "suspend this business and block its access",
      delete: "permanently delete this business and all its workspace data"
    };
    if (!window.confirm("Are you sure you want to " + labels[action] + "?")) return;
    setBusy(action);
    setMessage("");
    try {
      const response = await fetch("/api/admin/business-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Action failed.");
      setMessage(result.message || "Updated.");
      if (action === "delete") {
        window.location.reload();
      } else {
        window.location.reload();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy("");
    }
  }

  return <div className="admin-business-actions">
    <button type="button" disabled={!!busy} onClick={() => run("activate")}>{busy === "activate" ? "Working…" : "Activate 30 days"}</button>
    <button type="button" disabled={!!busy} onClick={() => run("extend")}>{busy === "extend" ? "Working…" : "Extend 30 days"}</button>
    {status === "expired" || status === "cancelled" || status === "past_due"
      ? <button type="button" disabled={!!busy} onClick={() => run("activate")}>Restore access</button>
      : <button type="button" disabled={!!busy} onClick={() => run("suspend")}>{busy === "suspend" ? "Working…" : "Suspend"}</button>}
    <button type="button" className="danger" disabled={!!busy} onClick={() => run("delete")}>{busy === "delete" ? "Deleting…" : "Delete"}</button>
    {message && <small role="status">{message}</small>}
  </div>;
}
