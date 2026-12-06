// 敏感字段加密：AES-256-GCM，密钥由 DATA_ENC_KEY 派生，密文格式 enc:v1:<iv>:<data>（base64）
const enc = new TextEncoder();
let keyPromise: Promise<CryptoKey> | null = null;

function getKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    const secret = process.env["DATA_ENC_KEY"];
    if (!secret) throw new Error("缺少加密密钥");
    keyPromise = crypto.subtle.digest("SHA-256", enc.encode(secret)).then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
  }
  return keyPromise;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encryptText(v: string | null): Promise<string | null> {
  if (v == null || v === "") return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await getKey(), enc.encode(v)));
  return `enc:v1:${b64(iv)}:${b64(data)}`;
}

export async function decryptText(v: string | null): Promise<string | null> {
  if (!v || !v.startsWith("enc:v1:")) return v;
  const [, , iv, data] = v.split(":");
  if (!iv || !data) return null;
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await getKey(), unb64(data));
  return new TextDecoder().decode(out);
}

/** 页面展示用脱敏：只留首尾 */
export function mask(v: string | null): string | null {
  if (!v) return v;
  return v.length <= 2 ? "*".repeat(v.length) : `${v[0]}${"*".repeat(Math.min(6, v.length - 2))}${v[v.length - 1]}`;
}
