/**
 * Flags are 256-bit random values. Because the fingerprint H(id, flag) is
 * public, a low-entropy flag could be brute-forced offline — so Flagless only
 * ever generates full-entropy flags and shows them as `flag{<64 hex>}`.
 */

export const generateFlag = (): Uint8Array => {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
};

export const generateSecretKey = generateFlag;

export const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export const fromHex = (hex: string): Uint8Array => {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw new Error('Expected 64 hex characters');
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export const formatFlag = (flag: Uint8Array): string => `flag{${toHex(flag)}}`;

/** Accepts `flag{...}` or bare hex. */
export const parseFlag = (text: string): Uint8Array => {
  const m = text.trim().match(/^flag\{([0-9a-fA-F]{64})\}$/);
  return fromHex(m ? m[1] : text);
};
