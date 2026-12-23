# Encryption at rest

## Intent

The Cases module stores patient data. Today the SQLite database and the invoice PDFs are plain files, so anyone who gets a copy of the data volume or of a backup can read everything. After this change such a copy is useless without a key that is kept elsewhere.

"Quantum-safe" at rest means a symmetric cipher with a 256-bit key. No post-quantum algorithm is needed for stored data.

## Goals

- The whole database, including its WAL file, and all stored invoice PDFs are encrypted when a key is configured.
- Search, sorting, exports and the pathology import behave as before.
- An existing installation is converted without data loss.
- The key can be changed.

## Non-goals

- Protection against a compromised running server. The process holds the key.
- End-to-end encryption in the browser.
- Encrypting files users download (PDF and ZIP exports).
- TLS inside the app. Transport is the reverse proxy's job (see Transport).

## Anti-goals

- Starting with a wrong or missing key and creating a new, empty database.
- A conversion that can leave data neither readable as plaintext nor with the key.
- The key ending up in the data directory, a log or the audit log.

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| Disk or volume encryption (LUKS) | No code. Does not protect copied volume contents or backups taken from the running host. | Good addition, not enough alone |
| Encrypt the whole database and the files in the app | Native dependency changes, one-time conversion. Queries stay as they are. | **Chosen** |
| Encrypt individual fields (as Pocket ID and Komodo do for secrets) | Patient name, file number, birth date, comments and more would leave SQL search and sorting. | Rejected |

Chosen because nearly everything in Cases is sensitive, not a handful of secrets. Key handling follows Pocket ID.

## Design

### Key

- `ENCRYPTION_KEY` or `ENCRYPTION_KEY_FILE`; the file wins. Value: 32 random bytes, base64 (`openssl rand -base64 32`). Surrounding whitespace is ignored. Anything else aborts startup.
- Separate keys for database and files are derived from it with HKDF-SHA256.
- **Proposal, please confirm:** the key is optional. Without it the app runs as today and logs a warning, so other installations keep working after an update.
- A lost key means lost data. README says so and says to store it apart from the data and its backups.

### Database

- Replace `better-sqlite3` with `better-sqlite3-multiple-ciphers` (same API), default cipher ChaCha20-Poly1305, raw key (no passphrase derivation).
- One shared function opens the database and applies the key. `lib/db/index.ts`, `scripts/emergency-access.mjs` and `scripts/encryption.mjs` use it.
- `drizzle-kit migrate` (`npm run db:migrate`, `npm run seed`) cannot pass a key. With a key configured these use the app's migrator instead. The Docker build runs without a key and is unaffected.
- Finance data is in the same file and is encrypted too.

### Invoice files

- AES-256-GCM, fresh nonce per write, workspace and invoice id as associated data.
- File format: magic header with version, nonce, ciphertext, tag. The header tells encrypted and plaintext files apart.
- Only `lib/storage/invoice-files.ts` knows about this.

### Converting an existing installation

- On startup, before migrations, when a key is set: encrypt a plaintext database and any plaintext invoice files.
- Each item is written to a temporary file, read back and verified, then renamed over the original. An interrupted run continues on the next start.
- The app makes no plaintext backup. README tells the operator to take one first and to destroy it after checking the result.

### Startup rules

| Database | Key | Result |
|---|---|---|
| none | set | new encrypted database |
| plaintext | set | convert |
| encrypted | correct | start |
| encrypted | missing or wrong | abort with a clear message |
| plaintext | unset | start, warn |

### Rotation and removal

`node scripts/encryption.mjs rotate|decrypt`, run with the app stopped. `rotate` takes the new key from `NEW_ENCRYPTION_KEY` or `NEW_ENCRYPTION_KEY_FILE`. It can be repeated after an interruption: each item is tried with the new key, then the old one. Removing the variable never decrypts anything by itself. The script ships in the Docker image.

### Transport

Documentation only: run the app behind a TLS 1.3 reverse proxy offering `X25519MLKEM768` (Caddy example) and do not expose port 3000 to the network. This covers traffic recorded today and decrypted later.

## Limits

- Old plaintext blocks can remain on the disk after conversion, and older backups stay readable. Both are the operator's to destroy.
- A key file inside the data volume or its backup gives no protection.

## Verification

No test suite exists. `npm run lint`, `npm run build`, then by hand:

- Each row of the startup table.
- Convert a seeded database with invoices; no patient name is found in any file under the data directory; search, invoice download and workspace export still work.
- Interrupt a conversion and a rotation, run again.
- `emergency-access.mjs` against an encrypted database.
- Docker image build and start.

## Left to the builder

- Module layout and exact file header bytes.
- How the conversion avoids running twice in parallel.
- Checking that the new package builds on Node 24 bookworm and is included in the standalone output.
