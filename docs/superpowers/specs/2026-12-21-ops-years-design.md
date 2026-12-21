# OPS lookup: multiple years and change tracking

Extends [2026-11-12-ops-lookup-design.md](2026-11-12-ops-lookup-design.md). That design stored exactly one dataset per file and replaced it on every upload; this one replaces that rule.

## Intent

Billing around the turn of the year needs the previous, the current and the next year's OPS data side by side. The 2027 Anhang 2 is available before the 2027 Hybrid-DRG list, and uploading it today would overwrite 2026. The user also wants to see what changed, both when uploading a new file and year over year when searching.

## Goals

- Always show three years in the search: previous, current and next calendar year (today: 2025, 2026, 2027). A year without data is shown as unavailable, not hidden.
- Uploading a file for one year replaces only that year.
- Every upload shows a change report before it is applied (what is new, removed, changed), and the user confirms.
- For any OPS code, the user can see how it changed from year to year.
- Hybrid-DRG fallback: if a year has an Anhang 2 but no Hybrid list, use the nearest earlier year's Hybrid list and mark it clearly as provisional ("Hybrid-Liste: Stand 2026, vorläufig"). The marker disappears once that year's list is uploaded. The AOP rule is unchanged.

## Non-goals

- No full audit trail of every historical file version; only the data currently stored per year plus the audit-log entry per upload.
- No year range beyond the three-year window in the UI; older stored years stay in the database but are not shown.
- No change to the AOP rule, the fixed codes or favorites' stored shape beyond what year support needs.

## Anti-goals

- A silent overwrite of a year without showing what changes.
- A Hybrid-DRG status of "unknown" that hides a blocking reason; the provisional fallback must stay visibly marked.

## Behavior

- The year is read from the `OPS 20xx` column header of each uploaded file (the parser already matches it); the file's year decides which year is replaced. A file with a different year than expected is shown in the report, not rejected.
- Search has a year switcher defaulting to the current calendar year. Result list and detail card show data of the selected year.
- Detail card: a "Years" comparison for that code across the three years (code present or not, §115b, Hybrid, surcharges, operation, monitoring, anesthesia), changed fields highlighted against the previous year.
- Upload report: compares against the previous stored version of the same year (quarterly update); if none exists, against the previous year. Shows counts (new / removed / changed) and a list of affected codes with the changed fields. Confirm applies the replacement; cancel changes nothing. Applies to both files; the Hybrid report lists codes that became or stopped being eligible.
- A "show changes" view lists all codes that differ between the selected year and the year before.
- Dataset info on the page lists file name, date and row count per file and year, including the provisional Hybrid marker.

## Constraints

- Follow the project patterns in `CLAUDE.md`: route handlers call guards then `lib/services/*`, Zod validators, Drizzle schema plus migration (existing rows are migrated to their year, taken from the stored data or 2026), server-side prefetch, messages in `en-US` and `de-DE`.
- Only admins upload; all Cases users search.
- No test runner; verify with `npm run lint`, `npm run build` and a browser check with real files.

## Calls made without the user (to confirm)

- Window is calendar-year based and rolls over on 1 January.
- Changes are detected on the fields listed above plus description.
- Provisional Hybrid fallback picks the nearest earlier year that has a list.
- Upload is a two-step flow (report, then confirm).
- The "show changes" year-over-year view is included as the way to see year-to-year changes beyond a single code.

## Left to the builder

Schema shape (year column in composite keys), how the pending upload is held between report and confirm, diff function placement, UI layout of the comparison and report, how favorites resolve across years.
