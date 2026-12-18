# Cases UX Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the daily Cases workflow (moving case files through the status workflow) faster and smoother, mostly on desktop, over six independent sessions.

**Architecture:** Extract the board's status mutations into one shared hook so board rows, the case file sheet and the bulk bar use the same code. Move board filter state into URL search params, shared between the server page (prefetch) and the client. Then restyle the board header, sheet and phone layout on top of that.

**Tech Stack:** Next.js (pinned, newer than training data), React, TanStack Query, next-intl, shadcn/ui + Radix, Tailwind v4, sonner toasts, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-17-cases-ux-polish-design.md` (finding numbers below, e.g. "F4", refer to its Findings list).

## How to use this plan across sessions

Each **Session** below is independent and ends with a commit and push. Start a session by reading this file and the spec, then tick the boxes as you go. Do sessions in the order given in the Session log (Session 1's findings changed it: 2, 3, 7, 4, 5, 6, 8, 9). Record anything that changes the plan under "Session log" at the bottom.

## Global Constraints

- No test runner exists. Verify with `npm run lint`, `npm run build` and a browser walkthrough. Do not invent test commands.
- `node_modules` is not installed in a fresh container: run `npm ci` first. After that, read `node_modules/next/dist/docs/` for any Next.js API you touch (`middleware.ts` is now `proxy.ts`; `params`/`searchParams` are Promises in pages).
- Every user-facing string goes into both `messages/de-DE/cases.json` and `messages/en-US/cases.json` under the existing `Cases.*` namespaces.
- Pages keep the prefetch pattern: Server Component prefetches into a query client and wraps the client in `<HydrationBoundary>`. The prefetched query key must equal the client's key.
- Route handlers keep the shape: guard from `lib/auth/case-workspace-guards.ts` with `request.headers`, service in `lib/services/`, helpers from `lib/http.ts`, Zod validators in `lib/validators/`, `logAuditEvent` for mutations. UI changes must not weaken server-side checks.
- Existing UI primitives are reused: `components/ui/{segmented,stat-tile,empty-state,alert-dialog,tabs,popover,dropdown-menu,tooltip}.tsx`. Add no new libraries.
- Write commits as small steps; end commit messages with the attribution lines the session specifies. Push to the session's development branch.

## Review Focus

Inputs and conditions the spec implies but that are easy to miss. Each is pinned by a verification step in the task that owns it.

1. Garbage URL params (`?page=abc`, `?status=bogus`, `?sortKey=x`, `?archived=maybe`): must fall back to defaults, never crash or show an error page (Session 3, Task 1).
2. Undo or a row action on a case file whose status another user changed meanwhile: server returns a validation error, show an error toast and refetch, no crash (Session 2, Task 1).
3. Read-only members: no row actions, no "Save & next", no archive/delete, no selection checkboxes (Sessions 2 and 4).
4. Archived view (`archived=true`): row actions hidden, filters and page still kept in the URL (Session 3, Task 2).
5. Double click on an action button or on undo: the second click is ignored while pending (Session 2, Task 1).

## File Structure

New files:
- `lib/cases/status-transitions.ts`: pure map of status to available actions and inverses.
- `lib/cases/board-filters.ts`: pure parse/serialize of board URL params.
- `lib/hooks/use-debounced-value.ts`: generic debounce hook (check `lib/hooks/` first; the directory may not exist).
- `components/cases/use-case-file-actions.ts`: hook owning all status mutations, toasts and undo.
- `components/cases/case-status-actions.tsx`: primary action button plus "more" menu, for rows and sheet.
- `components/ui/confirm-dialog.tsx`: reusable AlertDialog wrapper.
- `components/cases/board-filters-popover.tsx`, `components/cases/status-chips.tsx`, `components/cases/case-file-card.tsx`.

Modified mostly: `components/cases/case-board-client.tsx` (978 lines, shrinks in Session 2), `components/cases/case-file-sheet.tsx`, `components/cases/bulk-action-bar.tsx`, `app/cases/[workspaceId]/page.tsx`, `lib/services/case-file-service.ts`, `app/api/case-workspaces/[id]/case-files/route.ts` and `.../ids/route.ts`, `components/layout/cases-mobile-nav.tsx`, messages files.

## Session setup (every session)

- [ ] Run `git pull`, `npm ci`, copy `.env.example` to `.env` (set `BETTER_AUTH_SECRET` to a local dummy of 32+ characters, `NODE_ENV=development`), run `npm run seed`, start `npm run dev`. Read `scripts/seed.ts` for the login and sample data.
- [ ] Log in with Playwright (pre-installed Chromium) and open `/cases`.

---

## Session 1: Review of the remaining pages (no product code)

Pages not yet reviewed: to-dos, submissions, invoices, batches, ops, pathology, doctors, settings, workspace list (`/cases`).

**Files:**
- Create: `docs/superpowers/specs/2026-12-17-cases-ux-review-findings.md`
- Modify: this plan (Session log and, if needed, new Sessions 7+)

### Task 1: Review and rate

- [ ] **Step 1:** For each page, read its `app/cases/**/page.tsx` and client component under `components/cases/`, then open it in the browser at desktop width (and once at 390px width) and use it like a daily user would: create, edit, filter, move, delete.
- [ ] **Step 2:** In the findings file, list each finding as `- [Pn] <page>: <observation> -> <proposed change>; gain: high|med|low; effort: S|M|L`. Look for the same classes as the spec: missing per-item actions, state lost on reload, `window.confirm`, identical empty states, per-keystroke queries, missing shortcuts, heavy headers, no phone layout.
- [ ] **Step 3:** Assign each finding to Session 2 to 6 or to a new Session 7+ with a one-line goal. Update the order in "How to use" if priorities changed.
- [ ] **Step 4:** Commit only the findings file and this plan. Expected: no product files changed (`git status` clean otherwise).

---

## Session 2: Fast workflow (F1, F10, F14)

### Task 1: Transitions and shared actions hook

**Files:**
- Create: `lib/cases/status-transitions.ts`, `components/cases/use-case-file-actions.ts`
- Modify: `components/cases/case-board-client.tsx`

**Interfaces:**
- Produces in `status-transitions.ts`:
  - `type CaseAction = "advance" | "queueForPvs" | "sendToPvs" | "markReturned" | "returnToProcessing" | "returnToMedizinControlling" | "markAwaitingInvoice"`
  - `nextActionsFor(status: CaseFileStatus): { primary: CaseAction | "assignInvoice" | null; secondary: CaseAction[] }`
  - `inverseActionFor(action: CaseAction): CaseAction | null`
- Produces in `use-case-file-actions.ts`: `useCaseFileActions(workspaceId: string): { run: (action: CaseAction, caseFileIds: string[], options?: { clearSelection?: () => void; silent?: boolean }) => void; isPending: boolean }`.
- Consumes: `CaseFileStatus` from `case-board-client.tsx`; existing endpoints under `/api/case-workspaces/[id]/case-files/*` and `/batches` (see the 7 mutations currently in `case-board-client.tsx`).

Calls to confirm in the browser (these are the plan's choices): primary action per status is `needs_processing` to `advance`; `medizin_controlling` and `queued_for_pvs` to `sendToPvs`; `sent_to_pvs` to `markAwaitingInvoice`; `awaiting_invoice` to link "assign invoice"; `done` none. Everything else goes in `secondary`. Inverses that exist today: `advance` to `returnToProcessing`, `queueForPvs` to `returnToMedizinControlling`. `sendToPvs` (creates a batch), `markReturned` (bumps `returnCount`) and `markAwaitingInvoice` have no inverse, so they get no undo.

- [ ] **Step 1:** Create `status-transitions.ts` exactly per the interface.
- [ ] **Step 2:** Verify the pure map: `npx tsx -e "import {nextActionsFor,inverseActionFor} from './lib/cases/status-transitions'; console.log(nextActionsFor('needs_processing'), inverseActionFor('advance'), inverseActionFor('sendToPvs'))"`. Expected: primary `advance`, secondary `[]`; then `returnToProcessing`; then `null`.
- [ ] **Step 3:** Implement `useCaseFileActions` by moving the 7 `useMutation` blocks, `invalidateAndClear` and their toasts out of `case-board-client.tsx`. `run` picks the endpoint by action. When the action has an inverse and `silent` is not set, the success toast carries an "Undo" action (sonner `action: { label, onClick }`) that calls `run(inverse, ids, { silent: true })`. `isPending` is true while any mutation runs and makes `run` return early (Review Focus 5). Errors show the server message, then invalidate `["case-files", workspaceId]` (Review Focus 2).
- [ ] **Step 4:** Replace the mutations in `case-board-client.tsx` with the hook; keep `BulkActionBar` props working. Keep `exportPdfMutation` and `selectAllMatchingMutation` in the board.
- [ ] **Step 5:** Run `npm run lint` and `npm run build`. Expected: both pass.
- [ ] **Step 6:** Browser: bulk-advance two `needs_processing` files, click Undo in the toast, expected both return to "Needs processing" and the status history shows both steps. Click a bulk action twice quickly; expected one request. Move a file in a second browser tab, then act on the stale row in the first; expected error toast and refreshed list.
- [ ] **Step 7:** Commit.

### Task 2: Row and sheet actions

**Files:**
- Create: `components/cases/case-status-actions.tsx`
- Modify: `components/cases/case-board-client.tsx`, `components/cases/case-file-sheet.tsx`, messages (`Cases.board`, `Cases.caseFileForm`)

**Interfaces:**
- Produces: `CaseStatusActions({ workspaceId, caseFile, canAct, size }: { workspaceId: string; caseFile: CaseFile; canAct: boolean; size?: "sm" | "default" })`. Renders the primary action as a button and the secondary ones in a `DropdownMenu` ("more"). Renders nothing when `!canAct`, when `caseFile.isArchived`, or when `nextActionsFor` yields nothing.
- Consumes: `useCaseFileActions`, `nextActionsFor`.

- [ ] **Step 1:** Implement the component with `type="button"` and `onClick` handlers that `stopPropagation` (row click opens the sheet).
- [ ] **Step 2:** Add an actions cell as the last table column; pass `canAct={canCreate}`. Add the header cell (empty label).
- [ ] **Step 3:** In the sheet, show the status badge under the title and the same component in the header area (edit mode only).
- [ ] **Step 4:** Add i18n strings for action labels by reusing the existing `bulkBar` labels via the same keys where possible; add `undo` and `moreActions`.
- [ ] **Step 5:** `npm run lint`, `npm run build`. Browser: each status shows the right primary action and menu; clicking a row action does not open the sheet; a read-only member (change membership in settings or via seed) sees no actions; an archived file shows none (Review Focus 3).
- [ ] **Step 6:** Commit.

### Task 3: "Save & next"

**Files:** Modify `components/cases/case-file-sheet.tsx`, messages (`Cases.caseFileForm`).

- [ ] **Step 1:** In create mode add a secondary submit button "Save & next" next to "Create". It calls `createMutation` with a `keepOpen` flag in the mutate options: on success invalidate, toast, clear the four fields (keep `caseType`), and focus the patient name input (use a ref; `autoFocus` only fires on mount). Plain "Create" still closes the sheet.
- [ ] **Step 2:** Hide it for read-only (`readOnly`) and edit mode.
- [ ] **Step 3:** Lint, build. Browser: create three files in a row with Save & next; expected three rows, the sheet stays open, focus is back on the name field; a duplicate file number shows the existing duplicate toast and keeps the fields.
- [ ] **Step 4:** Commit and push.

---

## Session 3: Board handling (F4 to F9)

### Task 1: URL-backed filters, shared between server and client

**Files:**
- Create: `lib/cases/board-filters.ts`, `lib/hooks/use-debounced-value.ts`
- Modify: `app/cases/[workspaceId]/page.tsx`, `components/cases/case-board-client.tsx`

**Interfaces:**
- Produces: `type BoardFilters` (same fields as the client's current `Filters`), `parseBoardFilters(params: { get(name: string): string | null }): BoardFilters` and `serializeBoardFilters(filters: BoardFilters): string`. `parseBoardFilters` returns only fields that differ from defaults (so `{}` for a clean URL) and ignores invalid values (unknown status/caseType/sortKey/sortDir, non-numeric or <1 page, malformed dates).
- `useDebouncedValue<T>(value: T, delayMs: number): T`.
- Consumes: types from `lib/services/case-file-service.ts` (`import type` only; the file imports the database).

- [ ] **Step 1:** Implement the two lib files.
- [ ] **Step 2:** Verify parsing: `npx tsx -e` calls with `new URLSearchParams("page=abc&status=bogus&sortKey=x&archived=maybe")` expecting `{}`; with `status=sent_to_pvs&page=2&archived=true` expecting those three fields only (Review Focus 1).
- [ ] **Step 3:** In `page.tsx`, accept `searchParams: Promise<Record<string, string | string[] | undefined>>`, build `URLSearchParams` from the first value of each key, call `parseBoardFilters`, and use the result both in `listCaseFiles` and in the `queryKey: ["case-files", workspaceId, filters]` so the key equals the client's.
- [ ] **Step 4:** In the client, initialise state from `useSearchParams()` through `parseBoardFilters`, and write changes back with `router.replace(`${pathname}?${qs}`, { scroll: false })`, preserving unrelated params such as `new`. Keep the existing `?new=case` handling working. Use the debounced search value (250 ms) in the query key and URL, the raw value in the input.
- [ ] **Step 5:** Lint, build. Browser: set status, type, search, page 2, sort; reload; expected identical view with no loading flash (prefetched); back button behaviour is sensible (`replace`, not `push`); open `/cases/<id>?page=abc&status=bogus`; expected default board (Review Focus 1); `?new=case` still opens the sheet and is cleaned from the URL.
- [ ] **Step 6:** Commit.

### Task 2: Empty states, selection note, returned quick filter

**Files:** Modify `lib/services/case-file-service.ts` (`CaseFileFilters`, `listCaseFiles`, `listCaseFileIds`, facet counts), `app/api/case-workspaces/[id]/case-files/route.ts` and `.../ids/route.ts` (parse `returned=true`), `lib/cases/board-filters.ts`, `case-board-client.tsx`, messages.

- [ ] **Step 1:** Add `returned?: boolean` to `CaseFileFilters`; when set, add `returnCount > 0` to the where clause in the list and ids queries. Parse `searchParams.get("returned") === "true"` in both routes. Add to `BoardFilters` parse/serialize.
- [ ] **Step 2:** Add a toggle chip "Returned only" beside the archive toggle. Verify with the seed or by returning a file from `sent_to_pvs`: only files with `returnCount > 0` show.
- [ ] **Step 3:** Compute `hasActiveFilters` (status, caseType, q, dates, returned). When the list is empty and it is true, show an `EmptyState` titled "No matches" with a "Reset filters" button that clears all filters; otherwise keep the existing empty states. Keep archived view working (Review Focus 4).
- [ ] **Step 4:** When a filter change clears a non-empty selection (`handleStatusFilterChange`, `toggleShowArchived`), show `toast.info` "Selection cleared".
- [ ] **Step 5:** Lint, build, browser check of each state. Commit.

### Task 3: Keyboard

**Files:** Modify `case-board-client.tsx`, messages.

- [ ] **Step 1:** Extend the existing `keydown` listener: `/` focuses the search input (ref), `Escape` clears the selection when no dialog is open. Skip when typing in inputs, as `n` already does.
- [ ] **Step 2:** Make rows focusable (`tabIndex={0}`); `ArrowDown`/`ArrowUp` move focus between rows, `Enter` opens the sheet, `Space` toggles selection when the checkbox exists.
- [ ] **Step 3:** Show the shortcuts: `<kbd>` hint `/` inside the search field and `N` on the "New case file" button tooltip.
- [ ] **Step 4:** Lint, build, browser. Commit and push.

### Task 4: Single-workspace redirect and OPS debounce (from Session 1: P6, P8)

**Files:** Modify `app/cases/page.tsx`, `components/layout/cases-header.tsx` (logo link), `components/cases/ops-client.tsx`.

- [ ] **Step 1:** In `app/cases/page.tsx`, when the user has exactly one active workspace and the URL has no `all=1` param, `redirect(`/cases/${id}`)`. Point the logo link in `cases-header.tsx` and the command palette entry "All workspaces" at `/cases?all=1`, otherwise the list becomes unreachable.
- [ ] **Step 2:** Replace the inline 250 ms `setTimeout` effect in `ops-client.tsx` with `useDebouncedValue(input.trim(), 250)`.
- [ ] **Step 3:** Lint, build. Browser: `/cases` with one workspace lands on its board; the logo and "All workspaces" still show the list; with two workspaces `/cases` shows the list; OPS search still debounces. Commit and push.

---

## Session 4: Case file sheet (F11 to F13)

### Task 1: Confirm dialog and sweep of `window.confirm`

**Files:** Create `components/ui/confirm-dialog.tsx`. Modify every file in `components/cases/` that calls `window.confirm` (currently 8 uses; find them with `grep -rn "window.confirm" components/cases`).

**Interfaces:**
- Produces: `ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, destructive, isPending, onConfirm }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; confirmLabel: string; destructive?: boolean; isPending?: boolean; onConfirm: () => void })`, built on `components/ui/alert-dialog.tsx`; `destructive` styles the action button with the destructive variant.

- [ ] **Step 1:** Implement `ConfirmDialog`.
- [ ] **Step 2:** In the sheet, archive uses a non-destructive dialog explaining "reversible, read-only while archived"; delete uses a destructive dialog explaining it cannot be undone. Put delete in a separate, visually quieter position (text-style destructive button under the actions), not equal weight with archive.
- [ ] **Step 3:** Replace the remaining `window.confirm` calls with the same component. Expected: `grep -rn "window.confirm" components/cases` returns nothing.
- [ ] **Step 4:** Lint, build, browser: Esc and the cancel button close without acting; the confirm button shows a pending state; no native dialogs appear. Commit.

### Task 2: Tabs and overflow menu

**Files:** Modify `components/cases/case-file-sheet.tsx`, messages.

- [ ] **Step 1:** In edit mode wrap content in `Tabs` from `components/ui/tabs.tsx`: "Details" (form, notices, archive/delete), "History" (`CaseStatusHistory`), "Comments" (`CaseComments`, show the count if `commentCount > 0`). Create mode shows only the form. Default tab is Details; reset to Details when the sheet opens.
- [ ] **Step 2:** Move the ID copy button into a small `DropdownMenu` ("more") in the sheet header with "Copy ID". Keep `idCopied` toast.
- [ ] **Step 3:** Lint, build, browser at desktop width, including read-only and archived cases (notices still visible, comments disabled correctly). Commit and push.

---

## Session 5: Board layout (F2, F3 desktop)

Judge each step in the browser with screenshots before moving on; if a change does not clearly improve the board, drop it and note it in the Session log.

### Task 1: Status chips replace tiles and status filter

**Files:** Create `components/cases/status-chips.tsx`. Modify `case-board-client.tsx`.

**Interfaces:** Produces `StatusChips({ value, counts, onChange }: { value: CaseFileStatus | "all"; counts: FacetCounts<CaseFileStatus>; onChange: (value: CaseFileStatus | "all") => void })` (one row of clickable chips with counts; wraps on narrow widths).

- [ ] **Step 1:** Implement the chips using `Segmented` if it fits, otherwise buttons with `aria-pressed`.
- [ ] **Step 2:** Remove the 7 `StatTile`s and the status `Segmented`; keep a single compact "Total" figure only if it reads well. Selecting a chip behaves exactly as `handleStatusFilterChange`.
- [ ] **Step 3:** Lint, build, screenshot before/after. Commit.

### Task 2: Filters popover and merged time column

**Files:** Create `components/cases/board-filters-popover.tsx`. Modify `case-board-client.tsx`, `lib/utils.ts` (add `formatRelativeTime(isoString: string, locale?: string): string` using `Intl.RelativeTimeFormat`), messages.

- [ ] **Step 1:** Move case type and the two date pickers into a "Filters" popover button with a badge showing the number of active filters; show removable chips for active filters next to the search field.
- [ ] **Step 2:** Merge "Status change" and "Added on" into one column "Updated" showing `formatRelativeTime(lastStatusChangeAt)` with a tooltip containing both full timestamps. Sorting by last status change stays; sorting by creation date moves to a sort option in the Filters popover.
- [ ] **Step 3:** Lint, build, screenshots at 1280px and 1920px. Commit and push.

---

## Session 6: Phone (F3 phone, F15)

### Task 1: Card list and labelled tabs

**Files:** Create `components/cases/case-file-card.tsx`. Modify `case-board-client.tsx`, `components/layout/cases-mobile-nav.tsx`, messages.

- [ ] **Step 1:** `CaseFileCard({ caseFile, selected, onToggle, onOpen, canSelect })` shows patient, file number, status and type badges, returned badge, relative time and comment count; the actions component from Session 2 sits at the bottom. Render cards below `md` and the table from `md` up (`md:hidden` / `hidden md:block`), same data and selection state.
- [ ] **Step 2:** In `cases-mobile-nav.tsx` show the label under every tab icon (drop the `sr-only` for inactive tabs) if five items still fit at 360px; otherwise keep the active-only label and add `title` text. Check the lookup slot opens correctly.
- [ ] **Step 3:** Lint, build, browser at 390px and 360px: no horizontal scroll, bulk bar does not cover the bottom nav, create button reachable. Commit and push.

---

## Session 7: Case file search in the command palette (P5)

Detail the tasks when starting, after Session 3 is merged (it defines `?case=` handling alongside the URL filters). Outline: add a debounced "Case files" group to `components/cases/cases-command-palette.tsx` that queries `/api/case-workspaces/[id]/case-files?q=` (max 8 results, workspace pages only); selecting a result navigates to `/cases/<workspaceId>?case=<id>`, which opens the sheet; add OPS, pathology and doctors to the navigation group. Verify in the browser: search by patient name, file number and ID; read-only members still see results; no results shows `noResults`.

## Session 8: To-dos without drag and drop (P9, P11)

Outline: "Move to column" in each card's menu (existing move endpoint), "Move left/right" for columns; first hand-create lists with cards, comments and assignees to review the untested parts (P11) and log new findings. Detail the tasks when starting.

## Session 9: Submissions list and lookup follow-ups (P12 to P15)

Outline: search by patient or file number in batches, collapse older months, richer batch rows, hide action in an overflow menu, admin upload call to action on an empty OPS page; check whether invoices link back to their case files. Detail the tasks when starting.

---

## Self-review notes

- Spec coverage: F1, F10, F14 in Session 2; F4 to F9 in Session 3; F11 to F13 in Session 4; F2 and F3 in Sessions 5 and 6; F15 in Session 6; unreviewed pages in Session 1.
- Types used across tasks: `CaseAction`, `nextActionsFor`, `inverseActionFor`, `useCaseFileActions`, `CaseStatusActions`, `BoardFilters`, `ConfirmDialog` are defined once in the task that produces them and referenced by exact name later.
- Known open points: undo coverage is limited to `advance` and `queueForPvs`; primary action choices in Session 2 Task 1 need a quick user check in the browser.

## Session log

- 2026-12-17, Session 1: reviewed all remaining pages (desktop and phone) and wrote `docs/superpowers/specs/2026-12-17-cases-ux-review-findings.md`. Plan changes: Session 3 gets Task 4 (single-workspace redirect, OPS debounce); new Sessions 7 to 9 (command palette case search, to-dos without drag and drop, submissions list). Suggested order: 2, 3, 7, 4, 5, 6, 8, 9. Seed note: seeded rows have no status history, so "last status change" shows 1970 until the seed is fixed (Session 5).
- 2026-12-17, Session 2: shipped Tasks 1 to 3 (`lib/cases/status-transitions.ts`, `useCaseFileActions` with Undo on advance/queue, `CaseStatusActions` in rows and sheet, "Save & next"). Plan changes: (a) the sheet closes after an action run from it, because it holds a snapshot of the case file and would show a stale status; (b) the table overflowed at 1400px with the new actions column, so "Added on" is hidden below `2xl` and both date columns show the date only (full timestamp in the cell tooltip), the actions column is sticky; sort by "Added on" is unavailable below `2xl` until Session 5 moves it into the Filters popover; (c) rows use the short label "To controlling" for `advance` (`bulkBar.advanceShort`); (d) `undo` lives in `Cases.board.toast`, `moreActions`/`advanceShort` in `Cases.board.bulkBar`. Seed login for Cases: `james@bettertracker.demo` (owner), `emma@...` is read-only; Sarah has no workspace.
- 2026-12-17, Session 2 follow-up (user feedback after testing): (a) `medizin_controlling` now has `queueForPvs` as primary and `sendToPvs` as secondary (row, sheet and bulk bar); `queued_for_pvs` keeps `sendToPvs` as primary. (b) New endpoint `case-files/return-to-sent-to-pvs` (`bulkReturnToSentToPvs`, only from `awaiting_invoice`), new action `returnToSentToPvs`: it is the inverse of `markAwaitingInvoice` (Undo toast), and is offered in the awaiting-invoice row menu and bulk bar. Undo now covers `advance`, `queueForPvs`, `markAwaitingInvoice`; `sendToPvs` and `markReturned` still have none. (c) Open idea, not done: undo toasts last sonner's default 4 s, consider ~8 s. All Sessions land in ONE pull request, https://github.com/panteLx/BetterTracker/pull/104 (branch `claude/nice-meitner-gw22i5`); tick the progress checklist in its description after each session. Next: Session 3. Note: `next build` rewrites `AGENTS.md`; run `git checkout AGENTS.md` before committing.
- 2026-12-17, Session 3: shipped Tasks 1 to 4. Board filters, sort and page live in the URL (`lib/cases/board-filters.ts`, shared by `page.tsx` prefetch and the client; search is debounced 250 ms via `lib/hooks/use-debounced-value.ts`, URL updates use `router.replace`). Garbage params fall back to defaults. New "Returned only" toggle (`returned=true` in list and ids routes/service), "No matches" empty state with "Reset filters" (also shown for an out-of-range page), `Selection cleared` toast, keyboard (`/` focus search, `Esc` clears selection, row focus with arrows/Enter/Space, `/` and `N` hints). `/cases` redirects to the board when the user has exactly one active workspace; logo and "All workspaces" link to `/cases?all=1`; OPS search uses `useDebouncedValue`. Verified with lint, build and a Playwright walkthrough on seed data. Next: Session 7.
- 2026-12-17, Session 3 follow-up: workspace list rows now have spacing (links were inline); board toggles "Returned only" and "Archived" moved from the header into the filter row, same pill outline/soft style (header keeps only "New case file").
- 2026-12-17, Session 7: command palette has a debounced "Case files" group (min 2 chars, max 8 hits, via `/case-files?q=`, works for read-only members) plus OPS, pathology and doctors in navigation; selecting a hit goes to `/cases/<ws>?case=<id>`, which the board resolves through the list endpoint (id search ignores archive state), opens the sheet and strips the param; unknown id shows a "Case file not found." toast. Verified with seed data as owner and read-only user. Next: Session 4.
- 2026-12-17, Session 4: `ConfirmDialog` (`components/ui/confirm-dialog.tsx`, caller closes it when the mutation settles, so the confirm button is disabled while pending) replaces all 8 `window.confirm` calls in `components/cases` (sheet, to-do columns, batches, doctors, workspace settings x2). Admin and tracker settings still use `window.confirm` (outside the Cases scope of the plan). Sheet: tabs Details / History / Comments (count), archive (non-destructive dialog) as outline button with a quiet text-style delete underneath. Ruling: ID copy is an icon button next to the status actions instead of a header "more" menu, because `CaseStatusActions` already has a "More actions" menu and two ellipsis buttons side by side would be confusing. Added `Common.cancel`. Verified in the browser (owner, read-only user, archived case file); unarchive still leaves the sheet open as before. Next: Session 5.
- 2026-12-17, Session 5: shipped Tasks 1 and 2. `StatusChips` (`components/cases/status-chips.tsx`, also exports `FacetCounts`) replaces the 7 stat tiles and the status Segmented; no separate Total figure, the "All" chip carries it. `BoardFiltersPopover` holds case type, submitted date range and a "By date added" sort option, with a count badge on the button and removable chips for active filters under the status chips. "Status change" and "Added on" are merged into "Updated" (`formatRelativeTime` in `lib/utils.ts`, tooltip shows both timestamps), which also removes the `2xl` workaround from Session 2; sort by creation date is now in the popover. Comments column header is an icon (label was truncated). Seed fix: `scripts/seed.ts` now writes one status-history row per case file (last status change is derived from history, so it showed 1970); existing local DBs need those rows backfilled. Verified with lint, build and screenshots at 1280 and 1920 px. Next: Session 6.
- 2026-12-17, Session 5 follow-up (user feedback): chip row lost the quick overview, so the status filter is now a row of 7 compact tiles (big count, small label, clickable, active = filled; `StatusChips` file kept, restyled). Case type is used often, so it moved out of the Filters popover into a Segmented next to the search field; the popover keeps submitted range and sort by date added.
- 2026-12-17, Session 6: shipped Task 1. `CaseFileCard` (`components/cases/case-file-card.tsx`) renders the board below `md` (table from `md` up, same selection state and `CaseStatusActions`). Mobile nav shows the label under every tab (fits at 360px). Bulk bar sits at `bottom-20` below `md` so it clears the bottom nav. Plan additions: status tiles become a horizontally scrolling row on phones (a 2-column grid pushed the cards below the fold), filter button and toggles share one wrapping row. Verified at 390 and 360 px: no horizontal scroll, bulk bar and create button reachable. Next: Session 8.
- 2026-12-18, Session 8: shipped. To-do cards have a "..." menu (Move up / Move down, Move to column with every other active column, appended at the end) using the existing move endpoint and its optimistic update; always visible on phones, hover/focus on desktop. Column header: archive and delete icon buttons folded into one "Column actions" menu with Move left / Move right (reuses the reorder mutation via `moveColumnBy`), archive and delete; drag and drop is unchanged. P11 hands-on check (lists, cards, comment, detail dialog, desktop and 390 px): no bugs found; assignee and due date were not exercised. New strings in `Cases.todos` (`moveUp`, `moveDown`, `moveToColumn`, `moveMenuAria`, `columnActions`, `moveColumnLeft`, `moveColumnRight`). Verified with lint, build and Playwright. Next: Session 9.
- 2026-12-18, Session 9: shipped P12, P13, P15. Submissions: search by patient name or file number (`?q=` on the batches endpoint, debounced, matches shown first in the row preview), batches grouped by month with only the newest month open (all open while searching or in the hidden list), rows show the first three patient names (`previewNames`), hide/unhide moved into a "..." menu (confirm dialog kept). OPS: for admins without uploaded data the empty state says to upload below and the admin panel is open directly under it. P14 (invoice to case file link) not verified: the seed has no invoices. Verified with lint, build and Playwright. All nine sessions are done.
- 2026-12-18, Submissions split (user request after Session 9): the in-page switch between PVS submissions and invoices became two real pages. `/submissions` shows the batches, `/invoices` the invoices (own prefetch and audit log); the header and the phone bar share one "Submissions" slot (dropdown / popover) like "Lookup", via `group` and `NAV_GROUPS` in `components/layout/cases-header.tsx`. `?tab=invoices` redirects to `/invoices`; the bulk bar and row menu link there directly; the command palette has an Invoices entry; `submissions-client.tsx` and `Cases.submissions` are gone, new `Cases.nav.pvsSubmissions` and `Cases.nav.invoices`. Verified in the browser at 1280 and 390 px.
- Add one line per later session: date, what shipped, what changed in the plan.
