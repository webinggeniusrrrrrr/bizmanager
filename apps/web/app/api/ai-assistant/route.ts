import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const amount = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatMoney = (value: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en", { maximumFractionDigits: 2 })}`;
  }
};

const percentChange = (current: number, previous: number) => {
  if (previous === 0) return current === 0 ? "0%" : "not comparable (there were no sales last month)";
  const change = ((current - previous) / Math.abs(previous)) * 100;
  return `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`;
};

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getClaims();
    const userId = auth?.claims?.sub;
    if (authError || !userId) {
      return Response.json({ error: "Please sign in to use BizManager AI." }, { status: 401 });
    }

    const { data: membership, error: memberError } = await supabase
      .from("business_members")
      .select("business_id, role")
      .eq("user_id", userId)
      .limit(1)
      .single();

    if (memberError || !membership) {
      return Response.json({ error: "Your business workspace could not be found." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const question = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";
    if (!question) return Response.json({ error: "Type a question to get started." }, { status: 400 });
    const history = Array.isArray(body.history)
      ? body.history.slice(-12).filter((entry: any) =>
          entry && (entry.role === "user" || entry.role === "assistant") && typeof entry.content === "string"
        ).map((entry: any) => ({ role: entry.role, content: entry.content.slice(0, 1200) }))
      : [];
    const previousUserQuestion = [...history].reverse().find((entry: { role: string }) => entry.role === "user")?.content || "";
    const isFollowUp = /^(and |also |what about|how about|why|explain|tell me more|go on|compare that|which one|what next|then what)/i.test(question)
      || (question.split(/\\s+/).length <= 4 && /^(last month|this month|this week|that|those|them|it|why|how|more)/i.test(question));
    const interpretedQuestion = isFollowUp && previousUserQuestion
      ? `${previousUserQuestion}. Follow-up: ${question}`
      : question;

    const role = String(membership.role);
    const businessId = String(membership.business_id);
    const canViewFinancials = ["owner", "manager"].includes(role);
    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("name,currency_code,category")
      .eq("id", businessId)
      .single();

    if (businessError || !business) {
      return Response.json({ error: "Business details could not be loaded." }, { status: 500 });
    }

    const now = new Date();
    const since = new Date(now);
    since.setMonth(since.getMonth() - 12);
    const sinceIso = since.toISOString();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const inRange = (date: string, start: Date, end?: Date) => {
      const value = new Date(date);
      return !Number.isNaN(value.getTime()) && value >= start && (!end || value < end);
    };

    const [salesResult, productsResult, debtsResult, itemsResult, expensesResult] = await Promise.all([
      supabase.from("sales").select("id,total,status,sold_at").eq("business_id", businessId).gte("sold_at", sinceIso).order("sold_at", { ascending: false }).limit(3000),
      supabase.from("products").select("name,is_active").eq("business_id", businessId).limit(1000),
      supabase.from("customer_debts").select("balance,status").eq("business_id", businessId).in("status", ["open", "partially_paid"]).limit(2000),
      supabase.from("sale_items").select("sale_id,item_name,quantity,line_total,unit_cost").eq("business_id", businessId).limit(10000),
      canViewFinancials
        ? supabase.from("expenses").select("amount,category,expense_date").eq("business_id", businessId).gte("expense_date", since.toISOString().slice(0, 10)).limit(3000)
        : Promise.resolve({ data: [], error: null })
    ]);

    if (salesResult.error || productsResult.error || debtsResult.error || itemsResult.error || expensesResult.error) {
      return Response.json({ error: "Some business records could not be loaded. Please try again." }, { status: 500 });
    }

    const completed = (salesResult.data || []).filter((sale) => sale.status === "completed");
    const completedIds = new Set(completed.map((sale) => sale.id));
    const items = (itemsResult.data || []).filter((item) => completedIds.has(item.sale_id));
    const thisMonth = completed.filter((sale) => inRange(sale.sold_at, monthStart));
    const lastMonth = completed.filter((sale) => inRange(sale.sold_at, previousStart, monthStart));
    const sumSales = (rows: typeof completed) => rows.reduce((sum, sale) => sum + amount(sale.total), 0);
    const totalSales = sumSales(completed);
    const currentSales = sumSales(thisMonth);
    const previousSales = sumSales(lastMonth);
    const currency = business.currency_code || "NGN";
    const money = (value: number) => formatMoney(value, currency);

    const ranking = new Map<string, { units: number; revenue: number }>();
    for (const item of items) {
      const name = String(item.item_name || "Unnamed product");
      const current = ranking.get(name) || { units: 0, revenue: 0 };
      current.units += amount(item.quantity);
      current.revenue += amount(item.line_total);
      ranking.set(name, current);
    }
    const soldProducts = [...ranking.entries()]
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.units - a.units);
    const activeNames = (productsResult.data || [])
      .filter((product) => product.is_active)
      .map((product) => String(product.name || "").trim())
      .filter(Boolean);
    const zeroSales = activeNames.filter((name) => !ranking.has(name));
    const debts = debtsResult.data || [];
    const debtTotal = debts.reduce((sum, debt) => sum + amount(debt.balance), 0);
    const expenseRows = canViewFinancials ? expensesResult.data || [] : [];
    const expenseTotal = expenseRows.reduce((sum, expense) => sum + amount(expense.amount), 0);
    const cogs = items.reduce((sum, item) => sum + amount(item.quantity) * amount(item.unit_cost), 0);
    const grossProfit = totalSales - cogs;
    const operatingProfit = grossProfit - expenseTotal;

    const q = interpretedQuestion.toLowerCase();
    const isSalesQuestion = /sales|revenue|turnover|income from sales/.test(q);
    const isProductQuestion = /product|item|best.?sell|slow.?sell|fewest|least/.test(q);
    const isDebtQuestion = /debt|owe|owing|outstanding|credit customer|receivable/.test(q);
    const isExpenseQuestion = /expense|spending|costs?/.test(q);
    const isProfitQuestion = /profit|loss|margin/.test(q);
    const isAdviceQuestion = /improve|focus|recommend|advice|suggest|what should|how can i grow|business doing/.test(q);
    const isTopQuestion = /best|top|most|popular|highest|selling well|fast/.test(q);
    const isLowQuestion = /fewest|least|lowest|slow|poor|not selling|zero/.test(q);

    let answer: string;
    const periodLabel = "the latest 12 months available";

    if (isDebtQuestion) {
      answer = debts.length
        ? `You have ${debts.length} open or partially paid customer debt account(s), with a combined outstanding balance of ${money(debtTotal)}. Review the oldest balances, follow up with customers politely, and update each account when payments are received.`
        : "There are no open or partially paid customer debt accounts recorded right now.";
    } else if (isExpenseQuestion && !canViewFinancials) {
      answer = "Expense reports are restricted to business owners and managers. I can still help you review product performance, sales activity and outstanding customer debts.";
    } else if (isProfitQuestion && !canViewFinancials) {
      answer = "Profit reports are restricted to business owners and managers. I can still help you review product performance, sales activity and outstanding customer debts.";
    } else if (isExpenseQuestion) {
      const byCategory = new Map<string, number>();
      for (const expense of expenseRows) {
        const category = String(expense.category || "Other");
        byCategory.set(category, (byCategory.get(category) || 0) + amount(expense.amount));
      }
      const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      answer = `Recorded expenses for ${periodLabel}: ${money(expenseTotal)}. ` +
        (categories.length ? `Largest categories: ${categories.map(([name, value]) => `${name} (${money(value)})`).join("; ")}.` : "No expense categories have been recorded in this period.");
    } else if (isProfitQuestion) {
      answer = `For ${periodLabel}, recorded completed sales total ${money(totalSales)}. Estimated cost of goods sold is ${money(cogs)}, giving estimated gross profit of ${money(grossProfit)}. Recorded expenses total ${money(expenseTotal)}, giving estimated operating profit of ${money(operatingProfit)}. These are estimates based on the records available, not audited accounts.`;
    } else if (isProductQuestion && isLowQuestion) {
      const low = soldProducts.slice(-5).reverse();
      const zeroText = zeroSales.length
        ? ` Active products with no matching sales in this period include: ${zeroSales.slice(0, 5).join(", ")}${zeroSales.length > 5 ? ", and others" : ""}.`
        : "";
      answer = low.length
        ? `Among products with recorded sales, the lowest unit counts are: ${low.map((product) => `${product.name} (${product.units} unit(s))`).join("; ")}.${zeroText} Check stock visibility, pricing and customer demand before deciding what to change.`
        : `No completed sale-item records were found in ${periodLabel}.${zeroText}`;
    } else if (isProductQuestion || isTopQuestion) {
      const top = soldProducts.slice(0, 5);
      answer = top.length
        ? `Your top products by units sold in ${periodLabel}: ${top.map((product, index) => `${index + 1}. ${product.name} — ${product.units} unit(s), ${money(product.revenue)} in recorded sales`).join("; ")}.`
        : "There are no completed sale-item records to rank yet. Once completed sales include item details, I can identify your best-selling products.";
    } else if (isSalesQuestion) {
      const averageOrder = completed.length ? totalSales / completed.length : 0;
      const lastMonthOnly = /last month|previous month/i.test(question) && !/compare|versus|vs/i.test(question);
      answer = lastMonthOnly
        ? `Last month, you recorded ${lastMonth.length} completed sale(s), totalling ${money(previousSales)}. The average sale value across the last 12 months is ${money(averageOrder)}. For comparison, this month so far is ${money(currentSales)} from ${thisMonth.length} completed sale(s).`
        : `This month so far, you have ${thisMonth.length} completed sale(s), totalling ${money(currentSales)}. Last month had ${lastMonth.length} completed sale(s), totalling ${money(previousSales)}. The month-on-month sales-value change is ${percentChange(currentSales, previousSales)}. Your average completed sale value across ${periodLabel} is ${money(averageOrder)}. Across the period, completed sales total ${money(totalSales)} from ${completed.length} sale(s).`;
    } else if (isAdviceQuestion) {
      const suggestions: string[] = [];
      if (currentSales < previousSales) suggestions.push("Sales value is below last month's total so far; review recent demand and follow up with previous customers.");
      else if (currentSales > previousSales) suggestions.push("Sales value is ahead of last month's total; identify which products or sales channels are contributing.");
      else suggestions.push("Compare sales activity across more weeks to identify a clear trend.");
      if (zeroSales.length) suggestions.push(`${zeroSales.length} active product(s) have no matching sales in the available period; check whether they are visible, correctly priced and still in demand.`);
      if (debts.length) suggestions.push(`Follow up on ${debts.length} outstanding customer account(s), totalling ${money(debtTotal)}.`);
      if (soldProducts.length) suggestions.push(`Keep reliable stock of ${soldProducts.slice(0, 2).map((product) => product.name).join(" and ")}, currently your leading product(s) by units sold.`);
      if (canViewFinancials && expenseTotal > 0) suggestions.push(`Review expense categories against the recorded total of ${money(expenseTotal)} to spot costs that may be controlled.`);
      if (completed.length === 0) suggestions.push("Record completed sales with item details consistently so future recommendations are based on enough evidence.");
      answer = `Here are practical areas to review for ${business.name}: ${suggestions.join(" ")} These recommendations are based on recorded activity, not assumptions. I will use the latest available records and the context of this conversation to make follow-up answers more relevant.`;
    } else {
      answer = `I can analyse ${business.name}'s recorded sales, product performance and outstanding customer debts${canViewFinancials ? ", expenses and estimated profit" : ""}. Try asking: “How are my sales performing this month?”, “Which products are selling best?”, “Which products have the fewest sales?”, or “Summarise my outstanding customer debts.”`;
    }

    return Response.json({ answer, contextUsed: isFollowUp ? "previous conversation" : "current question", dataPeriod: "latest 12 months available" });
  } catch (error) {
    console.error("BizManager AI request failed", error);
    return Response.json({ error: "Something went wrong while analysing your business. Please try again." }, { status: 500 });
  }
}
