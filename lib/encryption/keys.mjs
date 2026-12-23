// Plain ESM: imported by the app and by the standalone scripts run with bare node.
import crypto from "node:crypto";
import fs from "node:fs";

const KEY_FORMAT = /^[A-Za-z0-9+/]{43}=$/;

/**
 * Reads `<prefix>_FILE` (wins) or `<prefix>` and derives the two working keys.
 * Returns null when neither is set. A set but unusable value throws, so a
 * typo never silently means "unencrypted".
 *
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [prefix]
 * @returns {{ database: Buffer, files: Buffer } | null}
 */
export function loadKeys(env = process.env, prefix = "ENCRYPTION_KEY") {
  const file = env[`${prefix}_FILE`]?.trim();
  let value = env[prefix];

  if (file) {
    try {
      value = fs.readFileSync(file, "utf8");
    } catch (error) {
      throw new Error(`${prefix}_FILE cannot be read: ${file}`, { cause: error });
    }
  }

  value = value?.trim();
  if (!value && !file) return null;

  if (!value || !KEY_FORMAT.test(value)) {
    throw new Error(
      `${prefix} must be 32 random bytes in base64. Generate one with: openssl rand -base64 32`
    );
  }

  const master = Buffer.from(value, "base64");
  const derive = (purpose) =>
    Buffer.from(crypto.hkdfSync("sha256", master, "", `bettertracker:${purpose}`, 32));

  return { database: derive("database"), files: derive("files") };
}
