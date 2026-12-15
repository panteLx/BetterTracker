// Break-glass access when OIDC is unavailable: sets a one-time password for a
// superadmin. Usage: node scripts/emergency-access.mjs <superadmin-email>
import crypto from "node:crypto";
import path from "node:path";
import Database from "better-sqlite3";

// better-auth is bundled into the server build and not resolvable from the
// standalone image, so its scrypt format ("salt:key", hex) is reproduced here.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = crypto.scryptSync(password.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${key.toString("hex")}`;
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node scripts/emergency-access.mjs <superadmin-email>");
  process.exit(1);
}

const rawPath = (process.env.DATABASE_URL || "file:./data/sqlite.db").replace(
  /^file:/,
  ""
);
const dbPath = path.isAbsolute(rawPath)
  ? rawPath
  : path.join(process.cwd(), rawPath);
const db = new Database(dbPath, { fileMustExist: true });
db.pragma("foreign_keys = ON");

const account = db
  .prepare("SELECT id, role FROM user WHERE email = ?")
  .get(email);
if (!account || account.role !== "superadmin") {
  console.error("No superadmin with that email address exists.");
  process.exit(1);
}

const password = crypto.randomBytes(18).toString("base64url");
const hash = hashPassword(password);
const now = Date.now();

db.transaction(() => {
  const credential = db
    .prepare(
      "SELECT id FROM account WHERE user_id = ? AND provider_id = 'credential'"
    )
    .get(account.id);

  if (credential) {
    db.prepare(
      "UPDATE account SET password = ?, updated_at = ? WHERE id = ?"
    ).run(hash, now, credential.id);
  } else {
    db.prepare(
      "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?, ?, 'credential', ?, ?, ?, ?)"
    ).run(crypto.randomUUID(), account.id, account.id, hash, now, now);
  }

  db.prepare(
    "INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, severity, metadata_json, created_at) VALUES (?, NULL, 'emergency_password_set', 'user', ?, 'critical', ?, ?)"
  ).run(
    crypto.randomUUID(),
    account.id,
    JSON.stringify({ via: "scripts/emergency-access.mjs" }),
    now
  );
})();

console.log(`One-time password for ${email}:\n\n  ${password}\n`);
console.log(
  "Next: restart the app with AUTH_PASSWORD_ENABLED=true, sign in, change the\npassword, then set AUTH_PASSWORD_ENABLED=false again and restart."
);
