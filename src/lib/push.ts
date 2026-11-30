// Phone push for caregivers: subscribes this device and saves the subscription so the server can send missed-dose alerts.
import { supabase } from "../data/db";

const VAPID_PUBLIC_KEY = "BH9UfNS6TIR1kOV6vwnyKxztso2k4yJ4R_fzlpzHxioaoHFgZ0D-kwBr88i5b_g4ID83pumLmOq9h43OUMirK-8";

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () =>
  (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || (navigator as any).standalone === true;

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSub() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}

export async function pushActive(): Promise<boolean> {
  if (!pushSupported()) return false;
  const { sub } = await currentSub();
  if (!sub) return false;
  const { data } = await supabase.from("push_subscriptions").select("id").eq("endpoint", sub.endpoint).limit(1);
  return !!data?.length;
}

export async function enablePush(lang: string): Promise<"ok" | "denied" | "unsupported" | "error"> {
  if (!pushSupported()) return "unsupported";
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  try {
    const { reg, sub: existing } = await currentSub();
    const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
    const j: any = sub.toJSON();
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return "error";
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Cairo";
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert({ user_id: u.user.id, endpoint: sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz, lang }, { onConflict: "endpoint" });
    return error ? "error" : "ok";
  } catch {
    return "error";
  }
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const { sub } = await currentSub();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
