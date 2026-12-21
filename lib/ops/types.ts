import type { OpsField, DiffReport } from "@/lib/ops/diff";
import type { OpsEntry } from "@/lib/ops/parse";

export type DatasetFile = { fileName: string; uploadedAt: string; rowCount: number };

/** Keys are years as strings. */
export type OpsDatasetInfo = {
  anhang2: Record<string, DatasetFile>;
  hybrid: Record<string, DatasetFile>;
};

export type OpsResult = OpsEntry & { hybridDrg: boolean };

export type OpsYearEntry = {
  year: number;
  entry: OpsResult | null;
  hybridProvisional: boolean;
  isNew: boolean;
  changed: OpsField[];
};

export type OpsYearInfo = {
  year: number;
  anhang2: DatasetFile | null;
  hybrid: DatasetFile | null;
  /** Year of the Hybrid list actually used for this year, or null if there is none. */
  hybridYear: number | null;
  hybridProvisional: boolean;
};

export type UploadKind = "anhang2" | "hybrid";

export type UploadPreview = {
  kind: UploadKind;
  year: number;
  fileName: string;
  rowCount: number;
  outsideWindow: boolean;
  baseline: { type: "sameYear" | "previousYear"; year: number } | null;
  report: DiffReport | null;
};

export type OpsYearChanges = {
  year: number;
  previousYear: number;
  anhang2: DiffReport | null;
  hybrid: DiffReport | null;
};
