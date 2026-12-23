// `npm run db:migrate`: drizzle-kit cannot pass an encryption key, so this runs
// the same migrator the app uses at startup.
import fs from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDatabase, resolveDatabasePath } from "../lib/encryption/database.mjs";
import { loadKeys } from "../lib/encryption/keys.mjs";

const dbPath = resolveDatabasePath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = openDatabase(dbPath, loadKeys());
try {
  migrate(drizzle(db), { migrationsFolder: path.join(process.cwd(), "drizzle") });
} finally {
  db.close();
}
