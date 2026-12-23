// Plain ESM: imported by the app and by the standalone scripts run with bare node.
// Sealed layout: "BTE1" | 12-byte nonce | ciphertext | 16-byte GCM tag.
import crypto from "node:crypto";

const MAGIC = Buffer.from("BTE1");
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

export const HEADER_BYTES = MAGIC.length;

export function isSealed(bytes) {
  return bytes.length >= MAGIC.length && bytes.subarray(0, MAGIC.length).equals(MAGIC);
}

/**
 * @param {Buffer} bytes
 * @param {Buffer} key
 * @param {string} aad binds the ciphertext to its place, e.g. "workspaceId/invoiceId"
 */
export function sealFile(bytes, key, aad) {
  const nonce = crypto.randomBytes(NONCE_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([MAGIC, nonce, body, cipher.getAuthTag()]);
}

/**
 * Unsealed input is returned unchanged.
 *
 * @param {Buffer} bytes
 * @param {Buffer | null} key
 * @param {string} aad
 */
export function openFile(bytes, key, aad) {
  if (!isSealed(bytes)) return bytes;
  if (!key) {
    throw new Error(`The file ${aad} is encrypted but ENCRYPTION_KEY is not set.`);
  }

  const nonce = bytes.subarray(MAGIC.length, MAGIC.length + NONCE_BYTES);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce, {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
  try {
    return Buffer.concat([
      decipher.update(bytes.subarray(MAGIC.length + NONCE_BYTES, bytes.length - TAG_BYTES)),
      decipher.final(),
    ]);
  } catch (error) {
    throw new Error(`ENCRYPTION_KEY does not match the file ${aad}.`, { cause: error });
  }
}
