import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const dynamic = "force-dynamic";

async function getAdminEmail() {
  const authClient = await createClient();
  const { data, error } = await authClient.auth.getClaims();
  const email = String(data?.claims?.email || "").trim().toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS || "")
    .split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (error || !data?.claims?.sub || !email || !allowed.includes(email)) return null;
  return email;
}

export async function POST(request: Request) {
  const email = await getAdminEmail();
  if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (token.length < 40 || token.length > 4096) {
      return NextResponse.json({ error: "Invalid device token." }, { status: 400 });
    }

    const admin = createSubscriptionAdmin();
    const { error } = await admin.from("admin_push_tokens").upsert({
      token,
      admin_email: email,
      platform: "android",
      last_seen_at: new Date().toISOString(),
    }, { onConflict: "token" });

    if (error) {
      console.error("Admin push token registration failed:", error.message);
      return NextResponse.json({ error: "Could not register this device." }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
