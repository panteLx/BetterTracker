// Plain ESM: imported by the app and by the standalone scripts run with bare node.
// The only place that opens the SQLite file.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const PLAINTEXT_HEADER = Buffer.from("SQLite format 3\0");

export function resolveDatabasePath(url = process.env.DATABASE_URL) {
  const raw = (url || "file:./data/sqlite.db").replace(/^file:/, "");
  return path.isAbsolute(raw)
    ? raw
    : path.join(/* turbopackIgnore: true */ process.cwd(), raw);
}

/**
 * @param {string} dbPath
 * @returns {"none" | "plaintext" | "encrypted"}
 */
export function databaseState(dbPath) {
  let fd;
  try {
    fd = fs.openSync(dbPath, "r");
  } catch (error) {
    if (error.code === "ENOENT") return "none";
    throw error;
  }

  try {
    const header = Buffer.alloc(PLAINTEXT_HEADER.length);
    const length = fs.readSync(fd, header, 0, header.length, 0);
    if (length === 0) return "none";
    return header.equals(PLAINTEXT_HEADER) ? "plaintext" : "encrypted";
  } finally {
    fs.closeSync(fd);
  }
}

/** Sets the raw key, or with `pragma: "rekey"` changes it (null decrypts). */
export function applyKey(db, keys, pragma = "key") {
  // Pinned: a changed driver default would make existing databases unreadable.
  db.pragma("cipher='chacha20'");
  const value = keys ? `raw:${keys.database.toString("hex")}` : "";
  db.pragma(`${pragma}="${value}"`);
}

/**
 * @param {string} dbPath
 * @param {{ database: Buffer } | null} keys
 * @param {import("better-sqlite3").Options} [options]
 * @returns {import("better-sqlite3").Database}
 */
export function openDatabase(dbPath, keys, options) {
  const state = databaseState(dbPath);

  if (state === "encrypted" && !keys) {
    throw new Error(`The database ${dbPath} is encrypted but ENCRYPTION_KEY is not set.`);
  }

  const db = new Database(dbPath, options);
  try {
    if (keys && state !== "plaintext") applyKey(db, keys);
    // Surfaces a wrong key here instead of on the first real query.
    db.prepare("SELECT count(*) FROM sqlite_master").get();
  } catch (error) {
    db.close();
    if (error.code === "SQLITE_NOTADB") {
      throw new Error(`ENCRYPTION_KEY does not match the database ${dbPath}.`, { cause: error });
    }
    throw error;
  }
  return db;
}
