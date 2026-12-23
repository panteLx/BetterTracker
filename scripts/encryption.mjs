// Changes or removes the encryption key of the data directory. Stop the app
// first. An interrupted run is finished by running the same command again.
//   node scripts/encryption.mjs rotate   (current key + NEW_ENCRYPTION_KEY[_FILE])
//   node scripts/encryption.mjs decrypt  (current key)
import { convertDataDirectory } from "../lib/encryption/convert.mjs";
import { databaseState, resolveDatabasePath } from "../lib/encryption/database.mjs";
import { loadKeys } from "../lib/encryption/keys.mjs";

const USAGE = "Usage: node scripts/encryption.mjs rotate|decrypt";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const command = process.argv[2];
if (command !== "rotate" && command !== "decrypt") fail(USAGE);

try {
  const from = loadKeys();
  if (!from) fail("Set ENCRYPTION_KEY or ENCRYPTION_KEY_FILE to the current key.");

  const to = command === "rotate" ? loadKeys(process.env, "NEW_ENCRYPTION_KEY") : null;
  if (command === "rotate" && !to) {
    fail("Set NEW_ENCRYPTION_KEY or NEW_ENCRYPTION_KEY_FILE to the new key.");
  }

  const dbPath = resolveDatabasePath();
  if (databaseState(dbPath) === "none") fail(`No database found at ${dbPath}.`);

  convertDataDirectory(dbPath, from, to);
  console.log(
    command === "rotate"
      ? "Done. Replace ENCRYPTION_KEY with the new key before starting the app."
      : "Done. Remove ENCRYPTION_KEY before starting the app, or it encrypts the data again."
  );
} catch (error) {
  fail(error.message);
}
