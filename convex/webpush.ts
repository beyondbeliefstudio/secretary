"use node";
// Sends Web Push messages (RFC 8291 encryption, RFC 8292 VAPID) with Node's own crypto: no package needed.
import crypto from "node:crypto";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

const b64u = (b: Buffer) => b.toString("base64url");
const unb64u = (s: string) => Buffer.from(s, "base64url");
const SUBJECT = "https://personal-secretary.netlify.app";

function vapidJwt(audience: string, publicKey: string, privateKey: string) {
  const pub = unb64u(publicKey);
  const key = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64u(sig)}`;
}

/** aes128gcm content encoding for one subscription. */
function encrypt(p256dh: string, auth: string, payload: Buffer) {
  const uaPublic = unb64u(p256dh);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, unb64u(auth), Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]), 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, sealed]);
}

/** Makes the app's key pair once and returns the public half, for the browser to subscribe with. */
export const ensureKeys = internalAction({
  args: {},
  handler: async (ctx): Promise<string> => {
    const have = await ctx.runQuery(internal.notify.keys, {});
    if (have) return have.public_key;
    const ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();
    return await ctx.runMutation(internal.notify.saveKeys, { public_key: b64u(ecdh.getPublicKey()), private_key: b64u(ecdh.getPrivateKey()) });
  },
});

/** Sends one notification to every subscribed device. Returns how many devices took it. */
export const deliver = internalAction({
  args: { title: v.string(), body: v.string(), url: v.string(), tag: v.string() },
  handler: async (ctx, msg): Promise<number> => {
    const keys = await ctx.runQuery(internal.notify.keys, {});
    if (!keys) return 0;
    const subs = await ctx.runQuery(internal.notify.subs, {});
    const payload = Buffer.from(JSON.stringify(msg));
    let ok = 0;
    for (const s of subs) {
      try {
        const res = await fetch(s.endpoint, {
          method: "POST",
          headers: {
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            TTL: "3600",
            Urgency: "high",
            Authorization: `vapid t=${vapidJwt(new URL(s.endpoint).origin, keys.public_key, keys.private_key)}, k=${keys.public_key}`,
          },
          body: encrypt(s.p256dh, s.auth, payload),
        });
        if (res.ok) ok++;
        // The device unsubscribed or the app was removed from the Home Screen
        else if (res.status === 404 || res.status === 410) await ctx.runMutation(internal.notify.dropSub, { id: s._id });
        else console.error(`Push failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
      } catch (e) {
        console.error("Push error", e);
      }
    }
    return ok;
  },
});
