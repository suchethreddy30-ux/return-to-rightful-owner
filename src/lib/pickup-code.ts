// One-time pickup codes. Only the hash is stored; the code is shown to the owner once.
export const PICKUP_CODE_HOURS = 48;

export function generatePickupCode(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String((bytes[0] ?? 0) % 1_000_000).padStart(6, "0");
}

export async function hashPickupCode(claimId: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${claimId}:${code.trim()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface StoredCode {
  codeHash: string;
  expiresAt: string;
  usedAt: string | null;
}

export type CodeCheck = { ok: true } | { ok: false; error: string };

export async function checkPickupCode(
  stored: StoredCode | null,
  claimId: string,
  code: string,
  now: Date = new Date(),
): Promise<CodeCheck> {
  if (!stored) return { ok: false, error: "The owner hasn't opened their pickup code yet." };
  if (stored.usedAt) return { ok: false, error: "This code has already been used." };
  if (new Date(stored.expiresAt).getTime() <= now.getTime()) {
    return { ok: false, error: "This code has expired. Ask the owner to show a new one." };
  }
  if (!/^\d{6}$/.test(code.trim())) return { ok: false, error: "The code is six digits." };
  if ((await hashPickupCode(claimId, code)) !== stored.codeHash) {
    return { ok: false, error: "That code doesn't match." };
  }
  return { ok: true };
}
