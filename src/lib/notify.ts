// Local notifications only. They are shown by this device while the app is open or running in the background.
// There is no push server, so nothing arrives when the app is fully closed, and nothing is sent to another phone.
export const notifySupported = () => typeof window !== "undefined" && "Notification" in window;
export const notifyPermission = (): NotificationPermission | "unsupported" =>
  notifySupported() ? Notification.permission : "unsupported";
export const notifyEnabled = () => notifyPermission() === "granted" && localStorage.getItem("rafiq.notify") !== "off";
export const setNotifyEnabled = (on: boolean) => localStorage.setItem("rafiq.notify", on ? "on" : "off");

export async function requestNotify(): Promise<NotificationPermission | "unsupported"> {
  if (!notifySupported()) return "unsupported";
  const p = await Notification.requestPermission();
  if (p === "granted") setNotifyEnabled(true);
  return p;
}

export async function showNotice(title: string, body: string, tag: string, lang: string) {
  if (notifyPermission() !== "granted") return false;
  const opts: NotificationOptions = { body, tag, icon: "/icons/icon-192.png", lang, dir: lang === "ar" ? "rtl" : "ltr" };
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
    return true;
  } catch {
    try { new Notification(title, opts); return true; } catch { return false; }
  }
}

const SEEN = "rafiq.notified";
export const wasNotified = (k: string) => (JSON.parse(localStorage.getItem(SEEN) || "[]") as string[]).includes(k);
export const markNotified = (k: string) => {
  const a = (JSON.parse(localStorage.getItem(SEEN) || "[]") as string[]).slice(-200);
  a.push(k);
  localStorage.setItem(SEEN, JSON.stringify(a));
};
