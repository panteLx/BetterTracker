export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // Reading the signing secret validates it, so a misconfigured deployment
  // fails at container start instead of on the first request that touches auth.
  const { env } = await import("./lib/env");
  void env.authSecret;

  // Importing this opens the database, so a wrong or missing encryption key
  // also stops the container at start.
  const { migrateDatabase, warnIfUnencrypted } = await import("./instrumentation.node");
  warnIfUnencrypted();

  if (process.env.RUN_MIGRATIONS === "true") {
    migrateDatabase();
  }
}
