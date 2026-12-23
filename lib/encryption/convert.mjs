// Plain ESM: imported by the app and by the standalone scripts run with bare node.
// Encrypts, rotates or decrypts a data directory. Every item is written to a
// temporary file, verified and renamed over the original, so an interrupted run
// is finished by running it again.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { applyKey, databaseState, openDatabase } from "./database.mjs";
import { HEADER_BYTES, isSealed, openFile, sealFile } from "./files.mjs";

const LOCK_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * `from` is null on startup (encrypt what is still plaintext); rotate and
 * decrypt pass the current keys and require the app to be stopped.
 *
 * @param {string} dbPath
 * @param {{ database: Buffer, files: Buffer } | null} from
 * @param {{ database: Buffer, files: Buffer } | null} to
 */
export function convertDataDirectory(dbPath, from, to) {
  if (databaseState(dbPath) === "none") return;

  // Released by SQLite itself if the process dies, so it can never go stale.
  const lock = new Database(path.join(path.dirname(dbPath), ".encryption-lock.db"), {
    timeout: LOCK_TIMEOUT_MS,
  });
  try {
    lock.exec("BEGIN EXCLUSIVE");
    // A leftover of an interrupted run can hold a partly decrypted database.
    removeTemp(dbPath);
    const current = inspectDatabase(dbPath, from, to);
    // Files first: until the database is swapped, `from` stays the complete key.
    convertFiles(path.join(path.dirname(dbPath), "invoices"), from, to);
    if (!current.done) convertDatabase(dbPath, current.keys, to);
  } finally {
    lock.close();
  }
}

/** Opens with whichever of the two keys the database is currently under. */
function openCurrent(dbPath, from, to) {
  if (databaseState(dbPath) === "plaintext") {
    return { db: openDatabase(dbPath, null), keys: null };
  }

  const candidates = [to, from].filter(Boolean);
  if (candidates.length === 0) return { db: openDatabase(dbPath, null), keys: null };

  let failure;
  for (const keys of candidates) {
    try {
      return { db: openDatabase(dbPath, keys), keys };
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

function sameKeys(a, b) {
  return a === b || Boolean(a && b && a.database.equals(b.database));
}

function removeTemp(dbPath) {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    fs.rmSync(`${dbPath}.tmp${suffix}`, { force: true });
  }
}

/** Finds the current key and, for rotate and decrypt, that the app is stopped. */
function inspectDatabase(dbPath, from, to) {
  const { db, keys } = openCurrent(dbPath, from, to);
  const done = sameKeys(keys, to);
  try {
    // On startup another process may already be serving a converted database.
    if (done && !from) return { keys, done };
    // Folds the WAL into the main file, and fails while anyone else has it open.
    db.pragma("journal_mode = DELETE");
  } catch (error) {
    if (error.code === "SQLITE_BUSY") {
      throw new Error("The database is in use. Stop the app first.", { cause: error });
    }
    throw error;
  } finally {
    db.close();
  }
  return { keys, done };
}

function convertDatabase(dbPath, keys, to) {
  const temp = `${dbPath}.tmp`;
  fs.copyFileSync(dbPath, temp);

  const copy = openDatabase(temp, keys);
  try {
    applyKey(copy, to, "rekey");
  } finally {
    copy.close();
  }

  const check = openDatabase(temp, to);
  try {
    const result = check.pragma("quick_check", { simple: true });
    if (result !== "ok") throw new Error(`Converted database failed its check: ${result}`);
  } finally {
    check.close();
  }
  if (databaseState(temp) !== (to ? "encrypted" : "plaintext")) {
    throw new Error("Converted database has the wrong format.");
  }

  replace(temp, dbPath);
}

function convertFiles(baseDir, from, to) {
  if (!fs.existsSync(baseDir)) return;
  const failures = [];

  for (const workspaceId of fs.readdirSync(baseDir)) {
    const dir = path.join(baseDir, workspaceId);
    if (!fs.statSync(dir).isDirectory()) continue;

    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      if (name.endsWith(".tmp")) fs.rmSync(file, { force: true });
      else if (name.endsWith(".pdf")) {
        const aad = `${workspaceId}/${name.slice(0, -".pdf".length)}`;
        try {
          convertFile(file, aad, from, to);
        } catch (error) {
          failures.push(`${aad}: ${error.message}`);
        }
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(
      `${failures.length} invoice file(s) could not be converted:\n${failures.join("\n")}\n` +
        "The database was left unchanged. Keep the old key, restore or move these " +
        "files, then run again."
    );
  }
}

function startsSealed(file) {
  const header = Buffer.alloc(HEADER_BYTES);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, header, 0, HEADER_BYTES, 0);
  } finally {
    fs.closeSync(fd);
  }
  return isSealed(header);
}

function convertFile(file, aad, from, to) {
  // Startup only looks for plaintext files; reading every sealed PDF would slow it down.
  if (!from && startsSealed(file)) return;

  const bytes = fs.readFileSync(file);
  let plain = bytes;
  if (isSealed(bytes)) {
    if (to && opensWith(bytes, to.files, aad)) return;
    plain = openFile(bytes, from?.files ?? null, aad);
  } else if (!to) {
    return;
  }

  const next = to ? sealFile(plain, to.files, aad) : plain;
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, next);
  const written = fs.readFileSync(temp);
  if (!openFile(written, to?.files ?? null, aad).equals(plain)) {
    throw new Error(`Converted file failed its check: ${aad}`);
  }
  replace(temp, file);
}

function opensWith(bytes, key, aad) {
  try {
    openFile(bytes, key, aad);
    return true;
  } catch {
    return false;
  }
}

function replace(temp, target) {
  const fd = fs.openSync(temp, "r+");
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, target);
}
