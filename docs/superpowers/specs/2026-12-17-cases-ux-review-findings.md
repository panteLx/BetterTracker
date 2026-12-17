# Cases UX review findings (Session 1)

Reviewed on 2026-12-17 in the browser (desktop 1440px, phone 390px) with the seed data, logged in as the workspace owner, plus a read of the page and client code. Spec: `2026-12-17-cases-ux-polish-design.md`. Plan: `../plans/2026-12-17-cases-ux-polish.md`.

Format: `[Pn] page: observation -> proposed change; gain; effort; session`. Gain is high/med/low for daily desktop use, effort is S/M/L. Findings F1 to F15 from the spec are not repeated here.

## Confirmed in the browser (new details on F-findings)

- [P1] Board: the two date pickers show truncated placeholders at 1440px ("Submitted fro", "Submitted un") -> widen to about `w-44` or use a shorter placeholder ("From", "To") inside the Filters popover; gain low; S; Session 5.
- [P2] Board: "Last status change" shows "Jan 1, 1970" for every seeded row because the seed writes no status history and the column is `max(status history)` (`case-file-service.ts:208`). Real case files get a history row on create, so this is seed-only, but a null or epoch value would also look wrong after the relative-time change -> in Session 5 fall back to `createdAt` when the value is missing, and let `scripts/seed.ts` insert history rows so the demo data looks realistic; gain low; S; Session 5.
- [P3] Board on phone: 7 tiles, two date pickers and two filter bars push the table below the first screen; the Next dev badge overlaps the bottom nav (dev only, ignore) -> covered by Sessions 5 and 6; gain high on phone; M; Session 5/6.
- [P4] Case sheet: confirmed F10 to F13 (ID line, long stack, Archive and Delete side by side with equal weight, status history and comments always open) -> as planned; Session 2 and 4.

## Cases-wide

- [P5] Command palette (`cases-command-palette.tsx`): the "Search ⌘K" button suggests global search, but it only lists navigation and three actions; case files cannot be found, and the lookup pages (OPS, pathology, doctors) are missing from the navigation group -> add a "Case files" group that searches patient name, file number and ID (reuse `/api/case-workspaces/[id]/case-files?q=`, debounced) and opens the sheet via a `?case=<id>` param; add the three lookup pages; gain high; M; new Session 7.
- [P6] Workspace list (`/cases`): with a single workspace the user must click through the list every time -> when the user has exactly one active workspace, redirect to it (keep the list reachable from the header logo / a workspace switcher); gain med; S; Session 3 (can join Task 1 as an extra step or a small Task 4).
- [P7] Native `window.confirm` is used in seven places: case sheet (archive, delete), to-do lists (archive, delete), batches (hide), settings (delete workspace, remove member). Invoices, OPS favorites and pathology already use `AlertDialog` -> the Session 4 `ConfirmDialog` sweep covers all of them; gain med; S; Session 4 (already planned).
- [P8] Debounce already exists once, inline in `ops-client.tsx` (250 ms `setTimeout` effect) -> reuse the new `useDebouncedValue` there to avoid two patterns; gain low; S; Session 3.

## To-dos (`todo-board-client.tsx`)

- [P9] Columns and cards are reordered with native HTML5 drag and drop only (`draggable`, `onDragStart`) -> no touch support and no keyboard alternative; a move endpoint already exists (`.../items/[itemId]/move`) -> add a "Move to column" item in each card's menu and "Move left/right" for columns; gain med (high on phone); M; new Session 8.
- [P10] The weekday letter check strip is the only content when there are no lists, and the "Add column" box is a faint dashed button -> acceptable; no change; gain low; skip.
- [P11] Not exercised: lists with cards (seed has none), comments, assignment, item detail dialog -> test these when Session 8 starts, using a few hand-created lists.

## Submissions and invoices (`batches-client.tsx`, `invoices-client.tsx`)

- [P12] Batches: all 24 seeded batches render as one long list, every day expanded as a header with one collapsed row; no search and no way to jump to a patient's batch. Rows show only time and patient count -> add a search by patient or file number (a batch contains the case files), collapse older months, and show the first patient names or the file-number range on the row; gain med; M; new Session 9.
- [P13] Hide batch is a red eye-off icon with no label, guarded by `window.confirm` -> keep the confirm (covered by P7) and move hide into a "…" menu so it is not a one-click red target next to expand; gain low; S; Session 9.
- [P14] Invoices tab: empty state and upload work; the "Awaiting invoice" board status links to this tab via the bulk bar, but there is no reverse link from an invoice to its case files in the list -> not verified with data (seed has no invoices); check when Session 9 starts; gain unknown; skip until verified.

## Lookup pages

- [P15] OPS (`ops-client.tsx`): without uploaded data the page shows "No data uploaded yet" but also the full favorites list below it; for admins the upload lives in a collapsed "Data and fixed codes" section at the bottom -> when no data is uploaded and the user is an admin, show the upload call to action in the empty state; gain low; S; Session 9.
- [P16] Pathology and doctors: both have clean empty states and a primary action; doctors already has debounce-free instant search over a small list -> no change; gain low; skip.

## Settings (`case-workspace-settings-client.tsx`)

- [P17] Member permission changes apply immediately on selection; whether a success toast appears was not verified in the browser. Remove and Delete use `window.confirm` (P7) -> check the toast when doing the confirm sweep; gain low; S; Session 4.
- [P18] The "Danger zone" is clear and well separated; no change.

## Assignment

- Session 2 to 6: unchanged, plus P2, P3 notes inside Session 5 and 6.
- Session 3: add P6 (single-workspace redirect) and P8 (reuse the debounce hook in OPS).
- Session 4: P7 and P17 are already covered by the `ConfirmDialog` sweep.
- New Session 7 (after Session 3): P5, case file search in the command palette. High gain, because it avoids filtering the board just to open one file.
- New Session 8: P9, to-do card and column moves without drag and drop. Start with a quick hands-on check of lists with cards (P11).
- New Session 9: P12 to P15, submissions list and the small lookup follow-ups.

## Suggested order after Session 1

2, 3, 7, 4, 5, 6, 8, 9. Session 7 moves up because it speeds up the most common lookup. Sessions 8 and 9 are lower priority for a desktop-first team and can wait.
