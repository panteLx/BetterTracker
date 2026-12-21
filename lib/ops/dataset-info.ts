import type { DatasetFile, OpsDatasetInfo } from "@/lib/ops/types";

const LEGACY_YEAR = "2026";

const isFile = (v: unknown): v is DatasetFile =>
  typeof v === "object" && v !== null && typeof (v as DatasetFile).fileName === "string";

function toRecord(v: unknown): Record<string, DatasetFile> {
  if (isFile(v)) return { [LEGACY_YEAR]: v };
  if (typeof v !== "object" || v === null) return {};
  return Object.fromEntries(Object.entries(v).filter(([, file]) => isFile(file))) as Record<string, DatasetFile>;
}

/** Accepts the per-year shape, the legacy single-file shape (treated as 2026), or anything else (empty). */
export function normalizeDatasetInfo(raw: unknown): OpsDatasetInfo {
  const source = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return { anhang2: toRecord(source.anhang2), hybrid: toRecord(source.hybrid) };
}
