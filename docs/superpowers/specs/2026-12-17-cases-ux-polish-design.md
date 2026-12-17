# Cases UX polish design

## Intent

The Cases module works, but several everyday steps are slower or clunkier than they need to be. Users are used to the current board, so nothing is "broken", yet the flow could be smoother. The goal is a faster, calmer daily workflow (move many case files through the status workflow quickly) without a rewrite. Familiar things may change where the UX gain is clearly strong.

Usage profile: almost always desktop, occasionally phone. Desktop comes first, phone last.

This is a multi-session effort. Each package below is independently shippable and gets its own plan and session.

## Goals and non-goals

- Goals: fewer clicks per case file, state that survives reloads, consistent dialogs, discoverable shortcuts, a lighter board header, and findings from the not-yet-reviewed Cases pages.
- Non-goals: new modules or data model changes, changes to the status workflow itself, finance (trackers) module, auth/permissions.
- Anti-goals: a redesign that forces users to relearn the board for little gain; losing bulk actions; anything that weakens server-side permission checks.

## Findings (source for all packages)

Board (`components/cases/case-board-client.tsx`):
1. A single case file can only be advanced via checkbox + bulk bar; no per-row next-step action.
2. Header stack is heavy: 7 stat tiles, two segmented filters (status, case type) and two date pickers sit above the table. Tiles and status filter show the same counts.
3. 9 columns; "last status change" and "added on" are two full timestamps. No phone layout.
4. Filter, sort and page live only in React state (lost on reload, not shareable). `?new=case` is the only URL state.
5. Search fires per keystroke (new query key each time).
6. Selection is silently dropped when the status filter or archive toggle changes.
7. Empty state is identical for "no case files yet" and "no match for filters".
8. No quick view for returned case files (`returnCount > 0`).
9. Only `n` shortcut exists.

Case file sheet (`case-file-sheet.tsx`):
10. No status actions and no prominent status display; sheet closes after create, so entering several files is slow.
11. Details, status history and comments are stacked in one long scroll.
12. The raw ID button is shown as debug text at the top.
13. Archive/delete use `window.confirm`; delete sits beside archive with equal weight.

Bulk bar and toasts:
14. Status changes have no undo; users must move case files back manually.

Navigation (`cases-mobile-nav.tsx`):
15. Inactive phone tabs are icon-only (`sr-only` labels); lookup pages are collapsed into one slot.

Not yet reviewed: to-dos, submissions/invoices, batches, ops, pathology, doctors, settings, workspace list.

## Approaches

1. **Themed packages, low risk first (chosen):** each package ships alone and can be done in one session. Trade-off: the layout change comes late, so the board looks mostly familiar for a while.
2. **One board redesign:** more coherent result, but large, risky, and a poor fit for several short sessions.
3. **Quick wins only, one session:** fast, but leaves the larger gains unaddressed.

## Packages

Order: 0, 1, 2, 3, 4, 5. Packages 1 to 5 may be reordered after Package 0 if its findings change priorities.

**0. Review of remaining pages (no product code).** Read and, where useful, drive in the browser: to-dos, submissions/invoices, batches, ops, pathology, doctors, settings, workspace list. Output: a findings doc appended to this spec (or a sibling file) with each item rated by UX gain and effort, and assigned to an existing package or to new packages 6+.

**1. Fast workflow.** Per-row "next step" action on the board (the same transitions the bulk bar offers, reusing the existing mutations); status shown prominently with the same actions in the case file sheet; undo toast after status changes (where the API allows moving back, otherwise a clear confirmation); "Save & next" when creating a case file so several can be entered in a row. Findings 1, 10, 14.

**2. Board handling.** Filter, sort, page and archive toggle in URL search params (read on first render, written without scroll jump); debounced search; a note when a selection is cleared; empty state that distinguishes "no data" from "no match" with a "Reset filters" action; quick filter for returned case files; keyboard shortcuts (`/` focus search, `Esc` clear selection, arrow-key row focus, Enter to open) shown in the command palette or a hint. Findings 4 to 9.

**3. Case file sheet.** Tabs (Details / History / Comments) or equivalent; ID moved into an overflow menu; replace `window.confirm` with an `AlertDialog` that explains the effect (archive is reversible and read-only, delete is not); delete visually separated from archive. Findings 11 to 13.

**4. Board layout.** Merge status tiles and status filter into one set of clickable chips with counts (tiles optional on wide screens); collapse case type and date range into a "Filters" popover with removable active-filter chips; merge the two timestamp columns into one relative time with the exact date in a tooltip. Findings 2, 3 (desktop part). This is the largest visual change; judge it in the browser before shipping.

**5. Phone.** Card list instead of the table below `md`; labelled tabs or a clearer lookup slot in the bottom nav. Findings 3 (phone part), 15.

## Constraints and conventions

- Follow `CLAUDE.md`: the pinned Next.js has breaking changes, so check `node_modules/next/dist/docs/` before relying on API knowledge.
- Every user-facing string goes into both `messages/de-DE/cases.json` and `messages/en-US/cases.json`.
- Keep the page pattern: Server Component prefetches via TanStack Query, client component reads the warm cache. URL filter state must not break the prefetch (the server page reads the same params).
- Routes keep the guard, service, response-helper shape. UI changes must not weaken server-side permission checks.
- No test runner exists. Verify each package with `npm run lint`, `npm run build` and a browser check at desktop width (and phone width for packages 4 and 5).
- Reuse existing UI primitives (`Segmented`, `StatTile`, `EmptyState`, shadcn dialogs) instead of adding new libraries.

## Left to the builder

Component split and file names, exact tab/popover composition, wording of new strings, whether undo is implemented client-side (re-calling the inverse endpoint) or needs a new endpoint (decide in Package 1 after reading `case-file-service.ts`).

## Verification

Per package: lint, build, manual walkthrough of the affected flow on desktop in both locales; confirm bulk actions still work and read-only users see no write actions.
