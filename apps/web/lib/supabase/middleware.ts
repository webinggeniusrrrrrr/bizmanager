import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims?.sub;
  if (!userId) return response;

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname.startsWith("/admin") || pathname.startsWith("/api/admin");
  const isAuthRoute = pathname.startsWith("/auth") ||
    pathname === "/login" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password";
  const isBillingRoute = pathname === "/subscription" ||
    pathname.startsWith("/api/subscriptions/");
  if (isAdminRoute || isAuthRoute || isBillingRoute) return response;

  const { data: member } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (!member) {
    if (pathname === "/setup" || pathname.startsWith("/api/")) return response;
    const setupUrl = request.nextUrl.clone();
    setupUrl.pathname = "/setup";
    setupUrl.search = "";
    return NextResponse.redirect(setupUrl);
  }

  if (pathname === "/setup") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  const { data: subscription } = await supabase
    .from("business_subscriptions")
    .select("status,trial_ends_at,current_period_end")
    .eq("business_id", member.business_id)
    .maybeSingle();

  const now = Date.now();
  const trialValid = subscription?.status === "trialing" &&
    !!subscription.trial_ends_at &&
    new Date(subscription.trial_ends_at).getTime() > now;
  const paidValid = subscription?.status === "active" &&
    !!subscription.current_period_end &&
    new Date(subscription.current_period_end).getTime() > now;

  if (!trialValid && !paidValid) {
    const billingUrl = request.nextUrl.clone();
    billingUrl.pathname = "/subscription";
    billingUrl.search = "?access=expired";
    return NextResponse.redirect(billingUrl);
  }

  return response;
}
