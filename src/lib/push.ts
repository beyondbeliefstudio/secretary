// Browser side of push notifications.
export type PushState = "unsupported" | "needs-home-screen" | "blocked" | "off" | "on";

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function pushState(): Promise<{ state: PushState; endpoint: string | null }> {
  if (isIOS() && !isStandalone()) return { state: "needs-home-screen", endpoint: null };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return { state: "unsupported", endpoint: null };
  if (Notification.permission === "denied") return { state: "blocked", endpoint: null };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return { state: sub ? "on" : "off", endpoint: sub?.endpoint ?? null };
}

function keyBytes(b64url: string) {
  const s = atob(b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** Asks permission (must run from a tap) and returns the subscription to save. */
export async function subscribe(publicKey: string) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error(perm === "denied" ? "Notifications are blocked for this app." : "Notifications weren't allowed.");
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const device = isIOS() ? (/iPad/.test(navigator.userAgent) ? "iPad" : "iPhone") : /Mac/.test(navigator.userAgent) ? "Mac" : "Browser";
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device };
}

export async function unsubscribe() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  const endpoint = sub?.endpoint ?? null;
  await sub?.unsubscribe();
  return endpoint;
}
