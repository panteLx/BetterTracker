import type { HybridEntry, OpsEntry } from "@/lib/ops/parse";

export const OPS_FIELDS = [
  "description",
  "operation",
  "monitoring",
  "anesthesia",
  "funding",
  "hygiene",
  "aop115b",
  "hybridDrg",
] as const;
export type OpsField = (typeof OPS_FIELDS)[number];

type Value = string | boolean | null;
export type FieldChange = { field: OpsField; from: Value; to: Value };
export type DiffItem = {
  opsCode: string;
  description: string;
  kind: "added" | "removed" | "changed";
  changes: FieldChange[];
};
export type DiffReport = {
  counts: { added: number; removed: number; changed: number };
  items: DiffItem[];
  truncated: boolean;
};

export const DIFF_ITEM_LIMIT = 500;

type Comparable = OpsEntry & { hybridDrg?: boolean };

export function diffEntryFields(from: Comparable, to: Comparable): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of OPS_FIELDS) {
    const a = (from[field] ?? null) as Value;
    const b = (to[field] ?? null) as Value;
    if (a !== b) changes.push({ field, from: a, to: b });
  }
  return changes;
}

function build<T extends { opsCode: string; description: string }>(
  from: T[],
  to: T[],
  changesOf: (a: T, b: T) => FieldChange[]
): DiffReport {
  const before = new Map(from.map((e) => [e.opsCode, e]));
  const after = new Map(to.map((e) => [e.opsCode, e]));
  const items: DiffItem[] = [];

  for (const [opsCode, entry] of after) {
    const old = before.get(opsCode);
    if (!old) {
      items.push({ opsCode, description: entry.description, kind: "added", changes: [] });
      continue;
    }
    const changes = changesOf(old, entry);
    if (changes.length > 0) items.push({ opsCode, description: entry.description, kind: "changed", changes });
  }
  for (const [opsCode, entry] of before) {
    if (!after.has(opsCode)) items.push({ opsCode, description: entry.description, kind: "removed", changes: [] });
  }

  items.sort((a, b) => (a.opsCode < b.opsCode ? -1 : a.opsCode > b.opsCode ? 1 : 0));
  const counts = { added: 0, removed: 0, changed: 0 };
  for (const item of items) counts[item.kind]++;
  return { counts, items: items.slice(0, DIFF_ITEM_LIMIT), truncated: items.length > DIFF_ITEM_LIMIT };
}

export function diffAnhang2(from: OpsEntry[], to: OpsEntry[]): DiffReport {
  return build(from, to, diffEntryFields);
}

export function diffHybrid(from: HybridEntry[], to: HybridEntry[]): DiffReport {
  return build(from, to, (a, b) =>
    a.description !== b.description ? [{ field: "description", from: a.description, to: b.description }] : []
  );
}
