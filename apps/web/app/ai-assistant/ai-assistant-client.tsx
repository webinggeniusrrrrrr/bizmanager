"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Message = { role: "user" | "assistant"; content: string };
const suggestions = [
  "How are my sales performing this month?",
  "Which products are selling best?",
  "Which products have the fewest sales?",
  "Summarise my outstanding customer debts.",
  "What should I focus on to improve my business?"
];

export default function AIAssistantClient({ businessName, role }: { businessName: string; role: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const historyKey = `bizmanager-ai-chat-${businessName}`;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(historyKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed.filter((item): item is Message =>
            item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string"
          ).slice(-30));
        }
      }
    } catch {
      // A blocked or malformed local history should not prevent the assistant from working.
    }
    setHistoryReady(true);
  }, [historyKey]);

  useEffect(() => {
    if (!historyReady) return;
    try {
      window.localStorage.setItem(historyKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // Chat history is optional; the assistant remains usable if storage is unavailable.
    }
  }, [historyKey, historyReady, messages]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage(event?: FormEvent, preset?: string) {
    event?.preventDefault();
    const question = (preset ?? input).trim();
    if (!question || loading) return;
    const next = [...messages, { role: "user" as const, content: question }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, history: messages.slice(-12) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The assistant could not respond.");
      setMessages([...next, { role: "assistant", content: data.answer }]);
    } catch (err) {
      setMessages(next);
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="products-page ai-page">
    <header className="products-header">
      <Link href="/dashboard" className="products-brand"><img src="/bizmanager-logo.png" alt="BizManager logo" width="36" height="36" /><span>BizManager<small>{businessName}</small></span></Link>
      <nav><Link href="/dashboard">Overview</Link><Link href="/reports">Reports</Link><span className="current">AI Assistant</span></nav>
      <Link className="secondary-button" href="/dashboard">Back to dashboard</Link>
    </header>
    <section className="products-content ai-content">
      <div className="products-title-row"><div><p className="eyebrow">YOUR BUSINESS, WITH AI</p><h1>BizManager AI</h1><p className="muted">Ask questions and get insights from your recorded business activity.</p></div><span className="sale-count">✦ AI assistant</span></div>
      <section className="ai-chat-card">
        <div className="ai-chat-heading"><div className="ai-avatar">✦</div><div><b>Business assistant</b><small>Learns from your recent chat context and latest business records</small></div><span className="ai-online"><i/> Ready</span><button type="button" className="secondary-button" onClick={() => setMessages([])} disabled={!messages.length || loading}>Clear chat</button></div>
        <div className="ai-chat-body" aria-live="polite">
          {!messages.length && <div className="ai-welcome"><div className="ai-welcome-icon">✦</div><h2>What would you like to know?</h2><p>I can help explain sales trends, product performance and customer balances using your BizManager records.</p><div className="ai-suggestions">{suggestions.map(s=><button type="button" key={s} onClick={()=>sendMessage(undefined,s)} disabled={loading}>{s}<span>↗</span></button>)}</div></div>}
          {messages.map((m,i)=><div className={`ai-message ${m.role}`} key={i}><span className="ai-message-label">{m.role==="user"?"You":"BizManager AI"}</span><p>{m.content}</p></div>)}
          {loading && <div className="ai-message assistant"><span className="ai-message-label">BizManager AI</span><p className="ai-thinking">Reviewing your business records…</p></div>}
          {error && <div className="ai-error" role="alert">{error}</div>}
        </div>
        <form className="ai-composer" onSubmit={sendMessage}>
          <textarea value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask something about your business…" rows={2} maxLength={1200} disabled={loading}/>
          <button className="primary-button" type="submit" disabled={loading || !input.trim()}>{loading?"Thinking…":"Send"} <span>↑</span></button>
        </form>
        <p className="ai-disclaimer">The assistant remembers up to 30 recent chat messages on this device to understand follow-up questions. Business insights are recalculated from your latest available records each time. Chat history stays in this browser and can be cleared above. Verify important figures in your reports.</p>
      </section>
      <p className="inventory-footnote">Access follows your workspace role{["owner","manager"].includes(role) ? "; financial summaries are enabled." : "; restricted financial summaries are hidden for staff roles."}</p>
    </section>
  </main>;
}
