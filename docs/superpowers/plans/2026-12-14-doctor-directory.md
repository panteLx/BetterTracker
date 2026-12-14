# Doctor Directory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A doctor phone/fax directory in the Cases module, for looking up and copying numbers.

**Architecture:** One module-wide `doctors` table with no workspace reference, served by `/api/doctors` following the OPS favorites pattern. The page lives under the workspace route so it gets the Cases header, and filters on the client.

**Tech Stack:** Next.js App Router, Drizzle + SQLite, Zod, TanStack Query, next-intl, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-12-14-doctor-directory-design.md`

## Global Constraints

- Fields: `name` (required), `phone` and `fax` (optional, stored as entered). No other fields, no link to case files.
- Every user with Cases module access may read, create, edit and delete (`requireCaseModuleApi`). Mutations are written to the audit log.
- UI strings in both `de-DE` and `en-US`; lookup group label "Nachschlagen" / "Lookup".
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (`AGENTS.md`).
- No test runner exists: verify with `npm run lint`, `npm run build`, and browser checks. Do not add one.
- Work on branch `claude/doctor-directory`. No Claude attribution in commits.

## Review Focus

- App served over plain HTTP on a LAN (`navigator.clipboard` is undefined): copying shows an error toast instead of failing silently, and the number stays selectable.
- Searching `030123499` finds `030 1234-99`: number matching ignores spaces, `-`, `/`, `(`, `)`.
- Empty or whitespace-only phone/fax is stored as `null`, shown as "–", with no copy button.
- Saving fails (entry deleted by someone else meanwhile, 404): the sheet stays open with the input intact and shows the error.
- A long name or number on a phone-width screen does not push the copy button off screen.

---

### Task 1: Data and API

**Files:**
- Modify: `lib/db/schema.ts` (add `doctors` next to `opsFavorites`)
- Create: `drizzle/0022_*.sql` (generated), `lib/validators/doctor.ts`, `lib/services/doctor-service.ts`, `app/api/doctors/route.ts`, `app/api/doctors/[id]/route.ts`

**Interfaces:**
- Produces:
  - Table `doctors`: `id` (uuid default), `name` (`text`, not null), `phone` (`text`), `fax` (`text`), `...timestamps`
  - `doctorSchema`: strict Zod object `{ name, phone, fax }`; `name` trimmed 1–200; `phone`/`fax` trimmed, max 50, optional, `""` and missing become `null`. `type DoctorInput`
  - `type Doctor = { id: string; name: string; phone: string | null; fax: string | null }`
  - `listDoctors(): Promise<Doctor[]>` (by name, case-insensitive), `createDoctor(input: DoctorInput)`, `updateDoctor(id: string, input: DoctorInput)` (both `Promise<Doctor>`), `deleteDoctor(id: string): Promise<void>`; unknown id throws `NotFoundError`
  - `GET /api/doctors` → `{ items }`; `POST` → 201 `{ item }`; `PUT /api/doctors/[id]` → `{ item }`; `DELETE` → `{ ok: true }`

- [ ] **Step 1:** Add the table, run `npm run db:generate`. Expected: one new migration containing only `CREATE TABLE \`doctors\``.
- [ ] **Step 2:** Write validator, service and routes, modeled on `lib/services/ops-favorite-service.ts` and `app/api/ops/favorites/`, but with `requireCaseModuleApi` on all four methods. Audit actions `doctor_created`, `doctor_updated`, `doctor_deleted`, resource type `doctor`.
- [ ] **Step 3:** Run `npm run db:migrate && npm run lint && npm run build`. Expected: all succeed.
- [ ] **Step 4:** Commit `feat(cases): add doctor directory data and API`.

### Task 2: Page and navigation

**Files:**
- Create: `app/cases/[workspaceId]/doctors/page.tsx`, `components/cases/doctors-client.tsx`, `components/cases/doctor-sheet.tsx`
- Modify: `components/layout/cases-header.tsx`, `components/layout/cases-mobile-nav.tsx`, `messages/{de-DE,en-US}/cases.json`

**Interfaces:**
- Consumes: `listDoctors()`, `Doctor`, the `/api/doctors` routes from Task 1.
- Produces: query key `["doctors"]`; message namespace `Cases.doctors`; nav key `doctors`.

- [ ] **Step 1:** Page modeled on `app/cases/[workspaceId]/ops/page.tsx`: same guard and redirect, prefetch `["case-workspaces"]` and `["doctors"]`, `CasesPageContainer`.
- [ ] **Step 2:** `DoctorsClient`: search input (name case-insensitive, numbers per Review Focus), rows with name, phone, fax and a copy button per number, "+ Arzt" button, empty states for "no entries" and "no match". `DoctorSheet` follows `case-file-sheet.tsx` (create/edit, delete with `window.confirm`).
- [ ] **Step 3:** Navigation. In `workspaceNavItems`, add `doctors` (icon `Contact`) after `pathology`. Desktop header renders `ops`, `pathology`, `doctors` as one "Lookup" dropdown (`DropdownMenu`, trigger styled with `segmentedItemClass`, active when any child is). Mobile nav includes `doctors` in `lookupItems` and excludes it from `navItems`.
- [ ] **Step 4:** Run `npm run lint && npm run build`. Expected: both succeed.
- [ ] **Step 5:** Browser check at 1280px and 390px: create, edit, delete; search `030123499` finds `030 1234-99`; copied fax equals the stored text; an entry without fax shows "–"; the lookup group reaches all three pages; German and English. Also open the app via a non-localhost HTTP address and confirm the copy error toast.
- [ ] **Step 6:** Commit `feat(cases): add doctor directory page`.
