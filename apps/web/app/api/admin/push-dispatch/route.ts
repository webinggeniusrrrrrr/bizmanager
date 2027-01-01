import { NextResponse } from "next/server";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { createSubscriptionAdmin } from "@/lib/subscription-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getFirebaseMessaging() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Firebase service account is not configured.");
  const serviceAccount = JSON.parse(raw);
  const app = getApps()[0] ?? initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: String(serviceAccount.private_key).replace(/\\n/g, "\n"),
    }),
  });
  return getMessaging(app);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createSubscriptionAdmin();
    const { error: scanError } = await admin.rpc("generate_admin_expiry_notifications");
    if (scanError) throw scanError;

    const { data: pending, error } = await admin
      .from("admin_notifications")
      .select("id,title,message,event_type")
      .is("push_sent_at", null)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) throw error;
    if (!pending?.length) return NextResponse.json({ sent: 0, pending: 0 });

    const { data: devices, error: deviceError } = await admin
      .from("admin_push_tokens")
      .select("token");
    if (deviceError) throw deviceError;
    const tokens = [...new Set((devices || []).map((device) => device.token).filter(Boolean))];
    if (!tokens.length) return NextResponse.json({ sent: 0, pending: pending.length, reason: "No registered Android devices." });

    const messaging = getFirebaseMessaging();
    let sent = 0;
    for (const item of pending) {
      const result = await messaging.sendEachForMulticast({
        tokens,
        notification: { title: item.title || "BizManager Admin", body: item.message || "You have a new admin alert." },
        data: { notificationId: String(item.id), eventType: String(item.event_type || "admin_alert") },
        android: { priority: "high", notification: { channelId: "bizmanager_admin_alerts" } },
      });
      const invalidTokens: string[] = [];
      result.responses.forEach((response, index) => {
        if (!response.success && (
          response.error?.code === "messaging/registration-token-not-registered" ||
          response.error?.code === "messaging/invalid-registration-token"
        )) invalidTokens.push(tokens[index]);
      });
      if (invalidTokens.length) {
        await admin.from("admin_push_tokens").delete().in("token", invalidTokens);
      }
      if (result.successCount > 0) {
        const { error: markError } = await admin.from("admin_notifications")
          .update({ push_sent_at: new Date().toISOString() }).eq("id", item.id).is("push_sent_at", null);
        if (markError) throw markError;
        sent++;
      }
    }
    return NextResponse.json({ sent, pending: pending.length });
  } catch (error) {
    console.error("Admin push dispatch failed:", error);
    return NextResponse.json({ error: "Push dispatch failed." }, { status: 500 });
  }
}
