/**
 * The row id of one owner's record on the Futbolín server (PocketBase), the
 * same function as `IslandID` in the private `futbolin-server` repo: SHA-256
 * of owner, collection and key, lower-case base32, first 26 characters.
 *
 * Deterministic, so any device can upsert a record without looking its row up
 * first; bound to the owner, so the server can refuse any row whose id is not
 * this function of its own owner and key, and nobody can take somebody else's.
 * SHA-256 only: no public-key crypto, nothing a quantum computer breaks.
 */

/** The one method of `crypto.subtle` this needs, typed structurally. */
export interface Digester {
  digest(algorithm: "SHA-256", data: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer>;
}

export const ISLAND_ID_LENGTH = 26;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** RFC 4648 base32, lower case, no padding. */
export function base32(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

export async function islandId(
  subtle: Digester,
  owner: string,
  collection: string,
  key: string,
): Promise<string> {
  const input = new TextEncoder().encode(`${owner}\u0000${collection}\u0000${key}`);
  const digest = await subtle.digest("SHA-256", input);
  return base32(new Uint8Array(digest)).slice(0, ISLAND_ID_LENGTH);
}
