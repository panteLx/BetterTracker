import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSettings, opsCodes, opsHybridCodes } from "@/lib/db/schema";
import { parseAnhang2, parseHybridList, type HybridEntry, type OpsEntry } from "@/lib/ops/parse";
import { normalizeDatasetInfo } from "@/lib/ops/dataset-info";
import { diffAnhang2, diffEntryFields, diffHybrid, type DiffReport } from "@/lib/ops/diff";
import { currentOpsYear, opsYearWindow, resolveHybridYear } from "@/lib/ops/years";
import type {
  OpsDatasetInfo,
  OpsResult,
  OpsYearChanges,
  OpsYearEntry,
  OpsYearInfo,
  UploadKind,
  UploadPreview,
} from "@/lib/ops/types";
import { opsFixedCodesSchema } from "@/lib/validators/ops";
import type { z } from "zod";

export type OpsFixedCodes = z.infer<typeof opsFixedCodesSchema>;
export type { OpsResult };

export const DEFAULT_OPS_FIXED_CODES: OpsFixedCodes = {
  letterPost: "40110",
  letterFax: "40111",
  flatUnder60: "07211",
  flatFrom60: "07212",
};

const DATASET_KEY = "opsDatasetInfo";
const FIXED_CODES_KEY = "opsFixedCodes";
const SEARCH_LIMIT = 100;
const INSERT_CHUNK = 500;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function readSetting<T>(key: string, fallback: T): T {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1).all()[0];
  return row ? (JSON.parse(row.valueJson) as T) : fallback;
}

// better-sqlite3 transactions are synchronous, so this uses .all()/.run().
function writeSetting(tx: Tx, key: string, value: unknown, userId: string | null) {
  const valueJson = JSON.stringify(value);
  const existing = tx.select({ id: appSettings.id }).from(appSettings).where(eq(appSettings.key, key)).all()[0];
  if (existing) {
    tx.update(appSettings)
      .set({ valueJson, updatedByUserId: userId, updatedAt: new Date() })
      .where(eq(appSettings.key, key))
      .run();
  } else {
    tx.insert(appSettings).values({ key, valueJson, updatedByUserId: userId }).run();
  }
}

const readDatasetInfo = (): OpsDatasetInfo => normalizeDatasetInfo(readSetting<unknown>(DATASET_KEY, null));

function hybridYearsWithRows(): number[] {
  return db
    .selectDistinct({ year: opsHybridCodes.year })
    .from(opsHybridCodes)
    .all()
    .map((r) => r.year);
}

export async function getOpsOverview(
  now: Date = new Date()
): Promise<{ fixedCodes: OpsFixedCodes; years: OpsYearInfo[]; defaultYear: number }> {
  const info = readDatasetInfo();
  const hybridYears = hybridYearsWithRows();
  const years = opsYearWindow(now).map((year): OpsYearInfo => {
    const hybridYear = resolveHybridYear(year, hybridYears);
    return {
      year,
      anhang2: info.anhang2[String(year)] ?? null,
      hybrid: info.hybrid[String(year)] ?? null,
      hybridYear,
      hybridProvisional: hybridYear !== null && hybridYear !== year,
    };
  });
  return {
    fixedCodes: { ...DEFAULT_OPS_FIXED_CODES, ...readSetting<Partial<OpsFixedCodes>>(FIXED_CODES_KEY, {}) },
    years,
    defaultYear: currentOpsYear(now),
  };
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export type OpsSearchFilters = { hideHybrid?: boolean; hideNo115b?: boolean };

export async function searchOps(
  query: string,
  year: number,
  filters: OpsSearchFilters = {}
): Promise<{ items: OpsResult[]; total: number }> {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return { items: [], total: 0 };

  const hybridYear = resolveHybridYear(year, hybridYearsWithRows());
  const inHybridList =
    hybridYear === null
      ? sql`0`
      : sql`exists (select 1 from ops_hybrid_codes h where h.year = ${hybridYear} and h.ops_code = ops_codes.ops_code)`;

  const codeExpr = sql`replace(replace(${opsCodes.opsCode}, '-', ''), '.', '')`;
  const conditions = [sql`ops_codes.year = ${year}`];
  for (const term of terms) {
    const plain = `%${escapeLike(term)}%`;
    const codeLike = `%${escapeLike(term.replace(/[-.]/g, ""))}%`;
    conditions.push(sql`(${codeExpr} like ${codeLike} escape '\\' or ${opsCodes.description} like ${plain} escape '\\')`);
  }
  if (filters.hideHybrid && hybridYear !== null) conditions.push(sql`not ${inHybridList}`);
  if (filters.hideNo115b) conditions.push(sql`ops_codes.aop_115b = 1`);
  const where = sql.join(conditions, sql` and `);

  const total = db.select({ n: sql<number>`count(*)` }).from(opsCodes).where(where).all()[0].n;
  const rows = db
    .select({
      opsCode: opsCodes.opsCode,
      description: opsCodes.description,
      operation: opsCodes.operation,
      monitoring: opsCodes.monitoring,
      anesthesia: opsCodes.anesthesia,
      funding: opsCodes.funding,
      hygiene: opsCodes.hygiene,
      aop115b: opsCodes.aop115b,
      // Qualified by hand: drizzle omits the table name in single-table selects, which would self-compare `h.ops_code`.
      hybridDrg: sql<number>`${inHybridList}`,
    })
    .from(opsCodes)
    .where(where)
    .orderBy(opsCodes.opsCode)
    .limit(SEARCH_LIMIT)
    .all();

  return { items: rows.map((r) => ({ ...r, hybridDrg: Boolean(r.hybridDrg) })), total };
}

function loadAnhang2(year: number): OpsEntry[] {
  return db
    .select({
      opsCode: opsCodes.opsCode,
      description: opsCodes.description,
      operation: opsCodes.operation,
      monitoring: opsCodes.monitoring,
      anesthesia: opsCodes.anesthesia,
      funding: opsCodes.funding,
      hygiene: opsCodes.hygiene,
      aop115b: opsCodes.aop115b,
    })
    .from(opsCodes)
    .where(eq(opsCodes.year, year))
    .all();
}

function loadHybrid(year: number): HybridEntry[] {
  return db
    .select({ opsCode: opsHybridCodes.opsCode, description: opsHybridCodes.description })
    .from(opsHybridCodes)
    .where(eq(opsHybridCodes.year, year))
    .all();
}

export async function getOpsHistory(opsCode: string, now: Date = new Date()): Promise<OpsYearEntry[]> {
  const info = readDatasetInfo();
  const hybridYears = hybridYearsWithRows();
  const window = opsYearWindow(now);

  const entries = window.map((year) => {
    const row = db
      .select()
      .from(opsCodes)
      .where(and(eq(opsCodes.year, year), eq(opsCodes.opsCode, opsCode)))
      .all()[0];
    const hybridYear = resolveHybridYear(year, hybridYears);
    const hybridDrg =
      hybridYear !== null &&
      db
        .select({ c: opsHybridCodes.opsCode })
        .from(opsHybridCodes)
        .where(and(eq(opsHybridCodes.year, hybridYear), eq(opsHybridCodes.opsCode, opsCode)))
        .all().length > 0;
    return {
      year,
      entry: row
        ? {
            opsCode: row.opsCode,
            description: row.description,
            operation: row.operation,
            monitoring: row.monitoring,
            anesthesia: row.anesthesia,
            funding: row.funding,
            hygiene: row.hygiene,
            aop115b: row.aop115b,
            hybridDrg,
          }
        : null,
      hybridProvisional: hybridYear !== null && hybridYear !== year,
    };
  });

  return entries.map((current, i) => {
    const previous = i > 0 ? entries[i - 1] : null;
    const previousHasData = previous ? Boolean(info.anhang2[String(previous.year)]) : false;
    const changed =
      previous?.entry && current.entry ? diffEntryFields(previous.entry, current.entry).map((c) => c.field) : [];
    return {
      ...current,
      isNew: Boolean(current.entry && previous && previousHasData && !previous.entry),
      changed,
    };
  });
}

export async function getOpsChanges(year: number): Promise<OpsYearChanges> {
  const previousYear = year - 1;
  const info = readDatasetInfo();
  const has = (kind: UploadKind, y: number) => Boolean(info[kind][String(y)]);
  return {
    year,
    previousYear,
    anhang2:
      has("anhang2", year) && has("anhang2", previousYear)
        ? diffAnhang2(loadAnhang2(previousYear), loadAnhang2(year))
        : null,
    hybrid:
      has("hybrid", year) && has("hybrid", previousYear)
        ? diffHybrid(loadHybrid(previousYear), loadHybrid(year))
        : null,
  };
}

export type ParsedUpload =
  | { kind: "anhang2"; year: number; entries: OpsEntry[] }
  | { kind: "hybrid"; year: number; entries: HybridEntry[] };

async function parseUpload(kind: UploadKind, bytes: Buffer): Promise<ParsedUpload> {
  return kind === "anhang2"
    ? { kind, ...(await parseAnhang2(bytes)) }
    : { kind, ...(await parseHybridList(bytes)) };
}


export async function previewParsedUpload(
  upload: ParsedUpload,
  fileName: string,
  now: Date = new Date()
): Promise<UploadPreview> {
  const info = readDatasetInfo();
  const stored = (year: number) => Boolean(info[upload.kind][String(year)]);
  const baselineYear = stored(upload.year) ? upload.year : stored(upload.year - 1) ? upload.year - 1 : null;

  let report: DiffReport | null = null;
  if (baselineYear !== null) {
    report =
      upload.kind === "anhang2"
        ? diffAnhang2(loadAnhang2(baselineYear), upload.entries)
        : diffHybrid(loadHybrid(baselineYear), upload.entries);
  }
  return {
    kind: upload.kind,
    year: upload.year,
    fileName,
    rowCount: upload.entries.length,
    outsideWindow: !opsYearWindow(now).includes(upload.year),
    baseline:
      baselineYear === null
        ? null
        : { type: baselineYear === upload.year ? "sameYear" : "previousYear", year: baselineYear },
    report,
  };
}

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += INSERT_CHUNK) out.push(items.slice(i, i + INSERT_CHUNK));
  return out;
}

export async function applyParsedUpload(
  upload: ParsedUpload,
  fileName: string,
  userId: string | null,
  now: Date = new Date()
): Promise<UploadPreview> {
  const preview = await previewParsedUpload(upload, fileName, now);
  const { year } = upload;

  db.transaction((tx) => {
    if (upload.kind === "anhang2") {
      tx.delete(opsCodes).where(eq(opsCodes.year, year)).run();
      for (const part of chunks(upload.entries)) tx.insert(opsCodes).values(part.map((e) => ({ ...e, year }))).run();
    } else {
      tx.delete(opsHybridCodes).where(eq(opsHybridCodes.year, year)).run();
      for (const part of chunks(upload.entries)) {
        tx.insert(opsHybridCodes).values(part.map((e) => ({ ...e, year }))).run();
      }
    }
    const current = readDatasetInfo();
    const next: OpsDatasetInfo = {
      ...current,
      [upload.kind]: {
        ...current[upload.kind],
        [String(year)]: { fileName, uploadedAt: new Date().toISOString(), rowCount: upload.entries.length },
      },
    };
    writeSetting(tx, DATASET_KEY, next, userId);
  });
  return preview;
}

export async function previewUpload(kind: UploadKind, bytes: Buffer, fileName: string, now?: Date) {
  return previewParsedUpload(await parseUpload(kind, bytes), fileName, now);
}

export async function applyUpload(
  kind: UploadKind,
  bytes: Buffer,
  fileName: string,
  userId: string | null,
  now?: Date
) {
  return applyParsedUpload(await parseUpload(kind, bytes), fileName, userId, now);
}

export async function updateFixedCodes(input: OpsFixedCodes, userId: string | null) {
  const value = opsFixedCodesSchema.parse(input);
  db.transaction((tx) => writeSetting(tx, FIXED_CODES_KEY, value, userId));
  return value;
}
