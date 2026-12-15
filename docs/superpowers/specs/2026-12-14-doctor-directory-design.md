# Doctor directory design

## Intent

The user needs to look up doctors' fax numbers in the Cases module and use them outside the app. The directory is independent of patient data.

## Goals and non-goals

- Goals: find a doctor by name, copy the fax number with one click, add/edit/delete entries quickly.
- Optional email address per doctor (added later), shown under the name and copyable.
- Non-goals: linking doctors to case files, sending faxes, import/export, other extra fields (specialty, address).

## Approaches

1. **One list for the whole Cases module (chosen):** each doctor is entered once and visible from every workspace, like OPS favorites. Everyone with Cases access sees the same entries.
2. **One list per workspace:** separates teams, but shared doctors are maintained twice.

## Design

- **Data:** new table `doctors` (`id`, `name`, `phone`, `fax`, timestamps), no workspace reference. `name` required, `phone`, `fax` and `email` optional, stored as entered.
- **Access:** every user with Cases module access may read, create, edit and delete (`requireCaseModuleApi`). Mutations are written to the audit log.
- **Page:** `/cases/[workspaceId]/doctors`. Table sorted by name, search field filtering by name or number, copy button on fax and phone, "+ doctor" button. Create/edit in a side sheet like the case file form; delete asks for confirmation.
- **Navigation:** OPS, pathology and doctors are grouped under "Lookup" ("Nachschlagen") in the desktop header, as the phone bottom bar already does for OPS and pathology. Doctors are added to that group on phones too.
- **Patterns:** route handlers → `lib/services/`, Zod validator, drizzle migration, server-side prefetch, messages in `de-DE` and `en-US`.

## Left to the builder

File names, component split, empty state wording, mobile layout of the list.

## Verification

`npm run lint`, `npm run build`, browser check on desktop and phone width.
