import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "@/lib/db";
import { loadKeys } from "@/lib/encryption/keys.mjs";

export function warnIfUnencrypted() {
  if (!loadKeys()) {
    console.warn(
      "ENCRYPTION_KEY is not set: database and invoice files are stored unencrypted."
    );
  }
}

export function migrateDatabase() {
  migrate(db, {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
}
