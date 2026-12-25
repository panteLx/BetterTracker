<div align="center">

# BetterTracker

**Your favorite self-hosted finance tracker!**

_BetterTracker is a self-hosted, multi-user expense and income tracker. Manage multiple trackers with custom categories, payees, and recurring schedules. Share trackers publicly, monitor your finances with statistics and charts, and administrate users via a built-in admin panel with role-based permissions and audit logging. A separate Cases area adds patient case file management for medical billing (PVS), with a status workflow, submission batches, per-case-type PDF exports, archiving, and shared to-do lists per workspace._

![Version](https://img.shields.io/github/v/release/pantelx/bettertracker?style=flat-square&label=version)
![Build](https://img.shields.io/github/check-runs/pantelx/bettertracker/main?style=flat-square&label=build)
![License](https://img.shields.io/github/license/pantelx/bettertracker?style=flat-square)

[Quick Start](#quick-start) · [GitHub Issues](https://github.com/panteLx/BetterTracker/issues) · [Discord](https://discord.gg/Ma4SnagqwE)

<details>
<summary>Show Screenshots</summary>
<img width="1920" height="1080" alt="dashboard" src="https://github.com/user-attachments/assets/43a2ba48-2aca-43cf-87d8-77423980042f" />
<img width="1920" height="1080" alt="statistics" src="https://github.com/user-attachments/assets/58ac9e7e-7172-4330-a864-8aea70436f6f" />
<img width="1920" height="1080" alt="schedules" src="https://github.com/user-attachments/assets/2fb02133-6061-4913-b21f-a3e1fe79584f" />
<img width="1920" height="1080" alt="transactions" src="https://github.com/user-attachments/assets/5b0e4150-3ac6-47ec-a40a-d47e8c2cf348" />
</details>

## Features

| Feature            | Description                                                     |
| ------------------ | --------------------------------------------------------------- |
| **Trackers**       | Multiple trackers with custom colors, currencies, and members   |
| **Transactions**   | Record income and expenses with categories and payees           |
| **Schedules**      | Recurring payment templates with flexible frequency settings    |
| **Statistics**     | Visual charts for monthly trends, category breakdowns, and more |
| **Public Sharing** | Share trackers publicly via a unique link with live statistics  |
| **Authentication** | Email/password or custom OIDC provider                          |
| **Admin Panel**    | User management, registration control, and audit logging        |
| **Roles**          | Superadmin, admin, and user roles with per-tracker permissions  |
| **Discord**        | Optional webhook notifications per tracker                      |
| **Cases**          | Patient case file management for PVS medical billing, with a status workflow, submission batches, PDF exports, and archiving |
| **Case To-dos**    | Shared, archivable to-do lists per case workspace                |

## Quick Start

</div>

### Docker

```bash
docker run -d \
  -p 3000:3000 \
  -v ./data:/app/data \
  -e BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
  -e BETTER_AUTH_URL=http://localhost:3000 \
  --name bettertracker \
  ghcr.io/pantelx/bettertracker:latest
```

Open http://localhost:3000. The first registered user becomes superadmin.

### Docker Compose

```bash
git clone https://github.com/panteLx/BetterTracker.git
cd BetterTracker
cp .env.example .env
# Edit .env and set BETTER_AUTH_SECRET
docker compose up -d
```

### From Source

```bash
git clone https://github.com/panteLx/BetterTracker.git
cd BetterTracker
npm install
cp .env.example .env
npm run db:migrate
npm run dev
```

<div align="center">

## Configuration

</div>

### Required

```bash
BETTER_AUTH_SECRET=          # openssl rand -base64 32
BETTER_AUTH_URL=http://localhost:3000
```

`BETTER_AUTH_SECRET` must be at least 32 characters. In production the app
refuses to start without it — every symmetric operation in the auth layer is
derived from it, so a shared default would be the same known value on every
install.

### Optional: A second reachable hostname or IP

```bash
BETTER_AUTH_ALLOWED_HOSTS=192.168.1.50
BETTER_AUTH_TRUSTED_ORIGINS=http://192.168.1.50:3000
```

Both default to `BETTER_AUTH_URL`, so a single-domain deployment doesn't need
to set them. Only add entries here if the app is *also* reachable through
another hostname or IP (e.g. a raw LAN IP alongside a public domain) —
anything listed is added on top of the default, not a replacement for it.

### Optional: Behind a reverse proxy

```bash
TRUSTED_PROXY_CIDRS=172.16.0.0/12   # CIDRs of the proxy in front of the app
```

`X-Forwarded-For` is only trustworthy when a proxy you control wrote it. Set
this to your proxy's network to get per-client login rate limiting and real
client IPs in the audit log. Leave it unset when the app is exposed directly:
the header is then ignored rather than trusted, login attempts share one
rate-limit bucket, and audit-log IPs are recorded as unknown.

### Optional: Encryption at rest

```bash
ENCRYPTION_KEY=             # openssl rand -base64 32
# or, instead:
ENCRYPTION_KEY_FILE=        # path to a file containing the key (wins)
```

With a key set, the database and the invoice PDFs are encrypted (ChaCha20-Poly1305
and AES-256-GCM, both with 256-bit keys). Without one they are stored as plain
files. Recommended if you store patient data.

- **Keep the key apart from the data and its backups.** A key file inside the
  data volume protects nothing.
- **A lost key means lost data.** There is no recovery.
- **Existing data is encrypted on the next start.** Back up the data directory
  first, check the result, then destroy that unencrypted backup. Older backups
  and old blocks on the disk stay readable until you destroy them.
- It protects copied disks, volumes and backups, not a compromised running
  server. Files users download (PDF and ZIP exports) are not encrypted.
- `drizzle-kit studio`, `push` and `pull` cannot open an encrypted database.
  Use `npm run db:migrate` to migrate.

#### Changing or removing the key

Stop the app first. If a run is interrupted, run it again before starting the app.

```bash
docker compose stop bettertracker
docker compose run --rm -e NEW_ENCRYPTION_KEY=<new key> bettertracker node scripts/encryption.mjs rotate
```

Then put the new key into `.env` and start the app. To remove encryption, run
`node scripts/encryption.mjs decrypt` the same way and delete `ENCRYPTION_KEY`
before starting. Without Docker: `npm run data:encryption rotate`.

#### Transport

Encryption at rest does not protect traffic. Run the app behind a TLS 1.3
reverse proxy with the post-quantum key exchange `X25519MLKEM768`, so recorded
traffic cannot be decrypted later. [Caddy](https://caddyserver.com) supports it:

```caddyfile
finance.example.com {
    reverse_proxy bettertracker:3000
}
```

Do not publish port 3000 to the network in that setup (remove `ports` from
`compose.yaml`, or bind it to `127.0.0.1:3000:3000`), and set
`BETTER_AUTH_URL` to the `https://` address.

### Optional: Custom OIDC

```bash
OIDC_DISPLAY_NAME=OpenID Connect
OIDC_DISCOVERY_URL=https://sso.example.com/.well-known/openid-configuration
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
OIDC_SCOPES=openid,profile,email
```

Register this redirect URI at your identity provider, using your public URL:

```
https://tracker.example.com/api/auth/oauth2/callback/oidc
```

### Optional: Localization

```bash
DEFAULT_LOCALE=en-US   # en-US or de-DE, used until a user picks a language
TZ=Europe/Berlin       # used for date/time formatting
```

See [.env.example](.env.example) for all options.

<div align="center">

## Cases Module

</div>

Patient case files live in their own **workspaces** (the same owner/admin/write/read permission model as trackers) inside the **Cases** area, reachable via the area switcher next to the theme toggle.

**Status workflow:** Needs processing → Medical controlling → Queued for PVS _(optional)_ → Sent to PVS → Done, with a Returned action that resets a case back to Needs processing and tracks a return count.

**PVS submissions:** Sending case files to PVS groups them into a dated submission batch with per-case-type PDF exports. Admins can hide/unhide a batch from the submissions list without changing its case files' status or history.

**Archiving:** Case files can be archived instead of deleted — they disappear from the default board (and from bulk actions and status counts) but stay intact and reversible via a "Show archived" toggle, where they're read-only until restored.

**To-dos:** Each case workspace has its own **Aufgaben/To-dos** tab with any number of shared to-do lists, visible and editable by every workspace member with write access. Lists can be archived and restored the same way as case files.

**Date entry:** Date fields (like a case file's date of birth) accept typed shorthand — `18.11.99`, `18111999`, or `181199` all resolve to `18.11.1999` (day/month order follows the active locale).

<div align="center">

## Database Commands

</div>

```bash
npm run db:migrate    # Apply migrations
npm run db:generate   # Generate migrations after schema changes
npm run db:studio     # Open Drizzle Studio GUI
```

<div align="center">

## Releasing

</div>

Maintainers with push access can cut a release from a clean `main` with:

```bash
npm run release patch   # 0.1.0 -> 0.1.1
npm run release minor   # 0.1.0 -> 0.2.0
npm run release major   # 0.1.0 -> 1.0.0
```

This bumps `package.json`/`package-lock.json`, commits, tags, and pushes, then
creates a GitHub release with auto-generated notes. The pushed tag triggers
[`container.yml`](.github/workflows/container.yml), which builds and
publishes the versioned Docker image. Requires the [GitHub CLI](https://cli.github.com)
to be installed and authenticated (`gh auth login`).

<div align="center">

## Docker Images

Images are available at `ghcr.io/pantelx/bettertracker`:

| Tag      | Description                  |
| -------- | ---------------------------- |
| `latest` | Latest stable release        |
| `vX.Y.Z` | Specific version             |
| `main`   | Development build (unstable) |

## Tech Stack

| Layer     | Technology                        |
| --------- | --------------------------------- |
| Framework | Next.js 16, React 19, TypeScript  |
| Database  | SQLite, Drizzle ORM               |
| Auth      | Better Auth                       |
| UI        | Tailwind CSS, shadcn/ui, Radix UI |
| Charts    | Recharts                          |

## Support

[GitHub Issues](https://github.com/panteLx/BetterTracker/issues) ·
[Buy Me a Coffee](https://www.buymeacoffee.com/pantel) ·
[GitHub Sponsors](https://github.com/sponsors/pantelx)

## License

MIT License. See [LICENSE](LICENSE) for details.

</div>
