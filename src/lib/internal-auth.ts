import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * 内部 API（/api/process-availability）呼び出し用の署名。
 * 送信側・受信側の両方がサーバー上にあるため、既存の SUPABASE_SERVICE_ROLE_KEY を鍵にした
 * HMAC-SHA256 をリクエスト本文に対して計算する（鍵そのものはネットワークに流さない）。
 */
export const INTERNAL_SIGNATURE_HEADER = "x-sontakun-signature";

function getSecret(): string | null {
  return process.env.INTERNAL_API_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

export function signInternalBody(body: string, secret: string | null = getSecret()): string {
  if (!secret) throw new Error("Internal API secret is not configured");
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifyInternalSignature(
  body: string,
  signature: string | null,
  secret: string | null = getSecret()
): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(signInternalBody(body, secret), "hex");
  let given: Buffer;
  try {
    given = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}
