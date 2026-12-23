# Encryption at Rest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Encrypt the SQLite database and the invoice PDFs when an encryption key is configured.

**Architecture:** All key, database and file logic lives in plain ESM under `lib/encryption/`, so both the app and the standalone scripts (run with bare `node` in the Docker image) import the same code. `better-sqlite3` is replaced by an npm alias to `better-sqlite3-multiple-ciphers`, so no import changes and drizzle-orm keeps working.

**Tech Stack:** better-sqlite3-multiple-ciphers 12.11.1 (ChaCha20-Poly1305), `node:crypto` (HKDF-SHA256, AES-256-GCM), drizzle-orm.

**Spec:** `docs/superpowers/specs/2026-12-23-encryption-at-rest-design.md`

## Global Constraints

- Key: `ENCRYPTION_KEY` or `ENCRYPTION_KEY_FILE` (file wins), 32 random bytes as base64, surrounding whitespace ignored, anything else aborts startup.
- The key is optional. Without it the app behaves as today and logs one warning.
- Database and file keys are separate HKDF-SHA256 derivations.
- Never create an empty database because a key is wrong or missing. Never log or store the key.
- `lib/encryption/*.mjs` imports only Node built-ins and `better-sqlite3` (no `@/` paths, no TypeScript).
- No test suite in this repo: checks are throwaway `node:assert` scripts in the scratchpad (`$SCRATCH`), not committed. Each task also passes `npm run lint` and `npm run build`.

## Review Focus

1. `ENCRYPTION_KEY=` left empty in `.env` counts as unset (Task 1).
2. `ENCRYPTION_KEY_FILE` pointing to a missing file aborts, never falls back to unencrypted (Task 1).
3. App was killed and left data only in the `-wal` file: conversion keeps those rows (Task 2).
4. `rotate` or `decrypt` while the app is running refuses and changes nothing (Task 3).
5. `next build` with a key in `.env` does not convert the local database (Task 2).

---

### Task 1: Driver, key loading, database opening

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `lib/encryption/keys.mjs`, `lib/encryption/database.mjs`

**Interfaces (produces):**
- `loadKeys(env = process.env, prefix = "ENCRYPTION_KEY"): { database: Buffer, files: Buffer } | null`
- `resolveDatabasePath(url = process.env.DATABASE_URL): string` (default `file:./data/sqlite.db`, relative to cwd)
- `databaseState(dbPath): "none" | "plaintext" | "encrypted"` (missing or empty file is `none`; plaintext starts with `SQLite format 3\0`)
- `openDatabase(dbPath, keys, options?): Database`

- [ ] **Step 1: Swap the driver**

Run: `npm install better-sqlite3@npm:better-sqlite3-multiple-ciphers@12.11.1`
Expected: `package.json` shows `"better-sqlite3": "npm:better-sqlite3-multiple-ciphers@^12.11.1"`.

- [ ] **Step 2: Write `$SCRATCH/t1.mjs`**

```js
assert.equal(loadKeys({}), null);
assert.equal(loadKeys({ ENCRYPTION_KEY: "  " }), null);
assert.throws(() => loadKeys({ ENCRYPTION_KEY: "password" }), /32 random bytes/);
assert.throws(() => loadKeys({ ENCRYPTION_KEY_FILE: "/nope" }), /ENCRYPTION_KEY_FILE/);
assert.deepEqual(loadKeys({ ENCRYPTION_KEY: ` ${k}\n` }), loadKeys({ ENCRYPTION_KEY: k }));
assert.deepEqual(loadKeys({ ENCRYPTION_KEY: other, ENCRYPTION_KEY_FILE: fileWithK }), loadKeys({ ENCRYPTION_KEY: k }));
assert.notDeepEqual(keys.database, keys.files);
// new database with keys: insert "SECRETNAME", close
assert.equal(databaseState(p), "encrypted");
assert.ok(!fs.readFileSync(p).includes("SECRETNAME"));
assert.throws(() => openDatabase(p, null), /ENCRYPTION_KEY is not set/);
assert.throws(() => openDatabase(p, wrongKeys), /does not match/);
```

Run: `node $SCRATCH/t1.mjs` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement both modules**

Key applied as `db.pragma(\`key="raw:hex:<64 hex>"\`)`. HKDF info strings: `bettertracker:database`, `bettertracker:files`. `openDatabase` reads `SELECT count(*) FROM sqlite_master` to surface `SQLITE_NOTADB` immediately and applies the key only to `none` or `encrypted` files.

- [ ] **Step 4: Run `node $SCRATCH/t1.mjs`** — Expected: exit 0.
- [ ] **Step 5: Lint, build, commit** `feat: add encryption key loading and encrypted database opening`

### Task 2: Invoice files, conversion, app wiring

**Files:**
- Create: `lib/encryption/files.mjs`, `lib/encryption/convert.mjs`
- Modify: `lib/db/index.ts`, `lib/storage/invoice-files.ts`, `instrumentation.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `sealFile(bytes, key, aad): Buffer`, `openFile(bytes, key, aad): Buffer` (returns unsealed input unchanged; sealed input with `key === null` throws), `isSealed(bytes): boolean`. Layout: `"BTE1"` + 12-byte nonce + ciphertext + 16-byte tag. AAD: `` `${workspaceId}/${invoiceId}` ``.
- Produces: `convertDataDirectory(dbPath, from, to): void`, where `from`/`to` are `Keys | null`. Covers encrypt, rotate and decrypt. Files are `<dirname(dbPath)>/invoices/<workspaceId>/<invoiceId>.pdf`.

- [ ] **Step 1: Write `$SCRATCH/t2.mjs`**

```js
const sealed = sealFile(pdf, keys.files, "w/i");
assert.ok(isSealed(sealed) && !sealed.includes("SECRETNAME"));
assert.deepEqual(openFile(sealed, keys.files, "w/i"), pdf);
assert.deepEqual(openFile(pdf, keys.files, "w/i"), pdf);
assert.throws(() => openFile(sealed, keys.files, "w/other"));
assert.throws(() => openFile(sealed, null, "w/i"), /ENCRYPTION_KEY/);
// fixture: a child process writes "SECRETNAME" in WAL mode and is SIGKILLed,
// so the row exists only in sqlite.db-wal; add one plaintext invoice
convertDataDirectory(p, null, keys);
assert.equal(databaseState(p), "encrypted");
assert.equal(rows(openDatabase(p, keys)).length, 1);
assert.ok(allFilesUnder(dir).every((f) => !fs.readFileSync(f).includes("SECRETNAME")));
convertDataDirectory(p, null, keys); // second run is a no-op
// interrupted run: stale sqlite.db.tmp and a still-plaintext invoice → both handled
```

Run it — Expected: FAIL (module not found).

- [ ] **Step 2: Implement `files.mjs` and `convert.mjs`**

Database first, then files. Database: skip if it already matches `to`; otherwise open with `from`, `PRAGMA journal_mode = DELETE` (folds in the WAL; `SQLITE_BUSY` becomes "stop the app first"), copy to `<db>.tmp`, `rekey` the copy (`rekey=''` to decrypt), check `PRAGMA quick_check` = `ok` with `to`, fsync, rename over the original. Run the journal-mode step even when the database already matches `to`, so a running app is always detected. Files: same temp, verify, rename pattern; a file already readable with `to` is skipped.

Parallel runs are excluded by holding `BEGIN EXCLUSIVE` on a side database `<dirname>/.encryption-lock.db` with a `busy_timeout`; the lock dies with the process.

- [ ] **Step 3: Run `node $SCRATCH/t2.mjs`** — Expected: exit 0.

- [ ] **Step 4: Wire the app**

- `lib/db/index.ts`: `loadKeys()`, then `convertDataDirectory(dbPath, null, keys)` when keys exist and the state is `plaintext` or `encrypted`, then `openDatabase`. Skip conversion when `NEXT_PHASE === "phase-production-build"`. Keep `enableWalMode`.
- `lib/storage/invoice-files.ts`: seal in `saveInvoiceFile`, open in `readInvoiceFile`. Signatures unchanged.
- `instrumentation.ts`: always import the database module at startup (not only when `RUN_MIGRATIONS`), and warn once when no key: `ENCRYPTION_KEY is not set: database and invoice files are stored unencrypted.`

- [ ] **Step 5: Check in the running app**

Seed without a key, upload an invoice, restart `npm run dev` with a key. Expected: search by patient name, invoice download and workspace export work; `grep -r "<seeded patient name>" data/` finds nothing. Then `ENCRYPTION_KEY=<key> NEXT_PHASE=phase-production-build` on a plaintext copy leaves it `plaintext`, and `npm run build` passes.

- [ ] **Step 6: Lint, build, commit** `feat: encrypt database and invoice files at rest`

### Task 3: Scripts and Docker image

**Files:**
- Create: `scripts/encryption.mjs`, `scripts/migrate.mjs`
- Modify: `scripts/emergency-access.mjs`, `package.json`, `Dockerfile`

**Interfaces:**
- Consumes: `loadKeys`, `resolveDatabasePath`, `openDatabase`, `convertDataDirectory`.
- Produces: `node scripts/encryption.mjs rotate|decrypt`; `npm run db:migrate`.

- [ ] **Step 1: Write `$SCRATCH/t3.sh`** — on a copy of the Task 2 data, asserting:
  - `rotate` with `NEW_ENCRYPTION_KEY` exits 0; database and invoice open with the new key only; running it again exits 0.
  - `rotate` with half the invoices already on the new key finishes.
  - `rotate` while another process holds the database open exits non-zero and changes nothing.
  - `decrypt` leaves a `SQLite format 3` database and `%PDF` invoices.
  - `rotate` without a new key, or without the old one, exits non-zero with a message.
  - `emergency-access.mjs <email>` and `db:migrate` work with the key on an encrypted database.

- [ ] **Step 2: Implement**
  - `encryption.mjs`: `rotate` = `convertDataDirectory(path, loadKeys(), loadKeys(process.env, "NEW_ENCRYPTION_KEY"))`; `decrypt` passes `null` as `to`. Usage text otherwise.
  - `migrate.mjs`: `openDatabase` + `drizzle-orm/better-sqlite3/migrator` with `./drizzle`. Used with and without a key.
  - `emergency-access.mjs`: replace `new Database` with `openDatabase(..., loadKeys(), { fileMustExist: true })`.
  - `package.json`: `"db:migrate": "node --env-file-if-exists=.env scripts/migrate.mjs"`, `"seed": "npm run db:migrate && tsx --env-file-if-exists=.env scripts/seed.ts"`, `"data:encryption": "node --env-file-if-exists=.env scripts/encryption.mjs"`.
  - `Dockerfile` runner stage: also copy `scripts/encryption.mjs` and `lib/encryption/`.

- [ ] **Step 3: Run `bash $SCRATCH/t3.sh`** — Expected: exit 0.
- [ ] **Step 4: Check the image** — `docker build -t bt-enc .`, start it with a key, `/api/health` returns 200, `docker exec <id> node scripts/encryption.mjs` prints usage. If Docker is unavailable, run the same against `.next/standalone` and report the image as unverified.
- [ ] **Step 5: Lint, build, commit** `feat: add key rotation script and encryption support in CLI tools`

### Task 4: Documentation

**Files:** Modify `README.md`, `.env.example`, `CLAUDE.md`

- [ ] **Step 1: README section "Encryption"** covering: key generation; store it apart from data and backups; lost key = lost data; back up before first start with a key, destroy that backup after checking; old disk blocks and older backups stay readable; rotate/decrypt with the app stopped (`docker compose run --rm bettertracker node scripts/encryption.mjs rotate`); `drizzle-kit studio|push|pull` cannot open an encrypted database; Caddy reverse proxy example (offers `x25519mlkem768` by default) and not publishing port 3000.
- [ ] **Step 2:** `.env.example` gets `ENCRYPTION_KEY=` and `ENCRYPTION_KEY_FILE=` with one comment each; `CLAUDE.md` "Data layer" gets two sentences (alias driver; open the database only through `lib/encryption/database.mjs`).
- [ ] **Step 3: Commit** `docs: describe encryption at rest`
