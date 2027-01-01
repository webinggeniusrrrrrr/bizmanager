import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type ChatMessage = { role: "user" | "assistant"; content: string };

const money = (value: unknown) => Number(value || 0);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getClaims();
    const userId = auth?.claims?.sub;
    if (authError || !userId) return Response.json({ error: "Please sign in to use BizManager AI." }, { status: 401 });

    const { data: membership, error: memberError } = await supabase
      .from("business_members").select("business_id, role").eq("user_id", userId).limit(1).single();
    if (memberError || !membership) return Response.json({ error: "Your business workspace could not be found." }, { status: 403 });

    const role = String(membership.role);
    const businessId = String(membership.business_id);
    const canViewFinancials = ["owner", "manager"].includes(role);
    const body = await request.json().catch(() => ({}));
    const question = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";
    const history = Array.isArray(body.history) ? body.history.slice(-8).filter((m: any) =>
      m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
    ).map((m: any) => ({ role: m.role, content: m.content.slice(0, 1200) })) as ChatMessage[] : [];
    if (!question) return Response.json({ error: "Type a question to get started." }, { status: 400 });

    const { data: business } = await supabase.from("businesses").select("name,currency_code,category").eq("id", businessId).single();
    if (!business) return Response.json({ error: "Business details could not be loaded." }, { status: 500 });

    const since = new Date();
    since.setMonth(since.getMonth() - 12);
    const sinceIso = since.toISOString();
    const [salesResult, productsResult, debtsResult, itemsResult, expensesResult] = await Promise.all([
      supabase.from("sales").select("id,total,status,sold_at").eq("business_id", businessId).gte("sold_at", sinceIso).order("sold_at", { ascending: false }).limit(3000),
      supabase.from("products").select("name,purchase_price,selling_price,is_active").eq("business_id", businessId).limit(1000),
      supabase.from("customer_debts").select("balance,status").eq("business_id", businessId).in("status", ["open", "partially_paid"]).limit(2000),
      supabase.from("sale_items").select("sale_id,item_name,quantity,line_total,unit_cost").eq("business_id", businessId).limit(10000),
      canViewFinancials
        ? supabase.from("expenses").select("amount,category,expense_date").eq("business_id", businessId).gte("expense_date", since.toISOString().slice(0, 10)).limit(3000)
        : Promise.resolve({ data: [], error: null })
    ]);
    if (salesResult.error || productsResult.error || debtsResult.error || itemsResult.error || expensesResult.error) {
      return Response.json({ error: "Some business records could not be loaded. Please try again." }, { status: 500 });
    }

    const sales = salesResult.data || [];
    const completed = sales.filter(s => s.status === "completed");
    const saleIds = new Set(completed.map(s => s.id));
    const items = (itemsResult.data || []).filter(i => saleIds.has(i.sale_id));
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const previousEnd = monthStart;
    const inRange = (date: string, start: Date, end?: Date) => {
      const d = new Date(date);
      return d >= start && (!end || d < end);
    };
    const thisMonthSales = completed.filter(s => inRange(s.sold_at, monthStart));
    const lastMonthSales = completed.filter(s => inRange(s.sold_at, previousStart, previousEnd));
    const sumSales = (rows: typeof completed) => rows.reduce((sum, s) => sum + money(s.total), 0);
    const ranked = new Map<string, { units: number; revenue: number }>();
    for (const item of items) {
      const name = String(item.item_name || "Unnamed product");
      const old = ranked.get(name) || { units: 0, revenue: 0 };
      old.units += money(item.quantity);
      old.revenue += money(item.line_total);
      ranked.set(name, old);
    }
    const productRanking = [...ranked.entries()].map(([name, v]) => ({ name, unitsSold: v.units, salesValue: v.revenue })).sort((a,b) => b.unitsSold - a.unitsSold);
    const debts = debtsResult.data || [];
    const expenseRows = canViewFinancials ? expensesResult.data || [] : [];
    const expenseTotal = expenseRows.reduce((sum, e) => sum + money(e.amount), 0);
    const cogs = items.reduce((sum, item) => sum + money(item.quantity) * money(item.unit_cost), 0);
    const context = {
      business: { name: business.name, category: business.category, currency: business.currency_code || "NGN" },
      access: canViewFinancials ? "Owner/manager: financial summaries permitted." : "Staff: expenses, operating profit and private financial reports are not provided.",
      period: "Sales and item data cover the latest 12 months available; month comparisons use the current and previous calendar month.",
      sales: {
        completedSaleCount12Months: completed.length,
        salesValue12Months: sumSales(completed),
        currentMonthSaleCount: thisMonthSales.length,
        currentMonthSalesValue: sumSales(thisMonthSales),
        previousMonthSaleCount: lastMonthSales.length,
        previousMonthSalesValue: sumSales(lastMonthSales)
      },
      productPerformance: {
        activeProductCount: (productsResult.data || []).filter(p => p.is_active).length,
        productsWithSales: productRanking.length,
        topProductsByUnits: productRanking.slice(0, 8),
        lowestProductsByUnits: productRanking.slice(-8).reverse()
      },
      customerDebts: {
        openAccounts: debts.length,
        outstandingBalance: debts.reduce((sum, d) => sum + money(d.balance), 0)
      },
      ...(canViewFinancials ? {
        expenses: { total12Months: expenseTotal, categories: Object.entries(expenseRows.reduce((acc: Record<string, number>, e) => { const k = String(e.category || "Other"); acc[k] = (acc[k] || 0) + money(e.amount); return acc; }, {})).map(([category, amount]) => ({ category, amount })) },
        estimatedGrossProfit12Months: sumSales(completed) - cogs,
        estimatedOperatingProfit12Months: sumSales(completed) - cogs - expenseTotal
      } : {})
    };

    const token = request.headers.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
    if (!token) return Response.json({ error: "AI service authentication is not configured for this deployment yet." }, { status: 503 });

    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-sonnet-5",
        temperature: 0.3,
        max_tokens: 900,
        messages: [
          { role: "system", content: `You are BizManager AI, a practical business reporting assistant. Answer using only the business data JSON provided below. Never invent numbers, records, dates, or causes. State when data is missing or limited. Explain that profit figures are estimates based on recorded sales, item costs and expenses, not audited accounts. Currency is ${business.currency_code || "NGN"}. Be concise, clear and helpful. Do not reveal customer or staff personal information. Respect the access field: if staff access, do not disclose or infer expenses, gross profit, operating profit or restricted financial information. Suggest sensible business actions only when supported by the data. Business data: ${JSON.stringify(context)}` },
          ...history,
          { role: "user", content: question }
        ]
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("BizManager AI Gateway error", response.status, detail.slice(0, 500));
      return Response.json({ error: response.status === 402 ? "AI credits are not available on the connected Vercel account yet." : "The AI service is temporarily unavailable. Please try again shortly." }, { status: 502 });
    }
    const result = await response.json();
    const answer = result.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return Response.json({ error: "The AI assistant returned an empty response. Please try again." }, { status: 502 });
    return Response.json({ answer: answer.trim() });
  } catch (error) {
    console.error("BizManager AI request failed", error);
    return Response.json({ error: "Something went wrong while analysing your business. Please try again." }, { status: 500 });
  }
}
