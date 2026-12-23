import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { loadKeys } from "@/lib/encryption/keys.mjs";

/** Opening the database runs the encryption conversion and checks the key. */
export async function openDatabaseOrExit() {
  try {
    return (await import("@/lib/db")).db;
  } catch (error) {
    // Next would keep serving 500s; exit so the container visibly fails.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

export function warnIfUnencrypted() {
  if (!loadKeys()) {
    console.warn(
      "ENCRYPTION_KEY is not set: database and invoice files are stored unencrypted."
    );
  }
}

export async function migrateDatabase() {
  migrate(await openDatabaseOrExit(), {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
}
