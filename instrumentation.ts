export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // Reading the signing secret validates it, so a misconfigured deployment
  // fails at container start instead of on the first request that touches auth.
  const { env } = await import("./lib/env");
  void env.authSecret;

  // A wrong or missing encryption key stops the container at start.
  const { migrateDatabase, openDatabaseOrExit, warnIfUnencrypted } = await import(
    "./instrumentation.node"
  );
  await openDatabaseOrExit();
  warnIfUnencrypted();

  if (process.env.RUN_MIGRATIONS === "true") {
    await migrateDatabase();
  }
}
