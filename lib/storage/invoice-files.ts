import fs from "fs/promises";
import path from "path";
import { env } from "@/lib/env";
import { resolveDatabasePath } from "@/lib/encryption/database.mjs";
import { openFile, sealFile } from "@/lib/encryption/files.mjs";
import { loadKeys } from "@/lib/encryption/keys.mjs";

const baseDir = path.join(path.dirname(resolveDatabasePath(env.databaseUrl)), "invoices");

const fileAad = (workspaceId: string, invoiceId: string) => `${workspaceId}/${invoiceId}`;

// Ids are server-generated UUIDs; reject anything else so a path can never escape baseDir.
const SAFE_ID = /^[A-Za-z0-9-]+$/;

export function invoiceFilePath(workspaceId: string, invoiceId: string) {
  if (!SAFE_ID.test(workspaceId) || !SAFE_ID.test(invoiceId)) {
    throw new Error("Invalid invoice file identifier");
  }
  return path.join(baseDir, workspaceId, `${invoiceId}.pdf`);
}

export async function saveInvoiceFile(workspaceId: string, invoiceId: string, bytes: Buffer) {
  const target = invoiceFilePath(workspaceId, invoiceId);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const keys = loadKeys();
  await fs.writeFile(
    target,
    keys ? sealFile(bytes, keys.files, fileAad(workspaceId, invoiceId)) : bytes
  );
}

export async function readInvoiceFile(workspaceId: string, invoiceId: string) {
  try {
    const bytes = await fs.readFile(invoiceFilePath(workspaceId, invoiceId));
    return openFile(bytes, loadKeys()?.files ?? null, fileAad(workspaceId, invoiceId));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteInvoiceFile(workspaceId: string, invoiceId: string) {
  await fs.rm(invoiceFilePath(workspaceId, invoiceId), { force: true });
}

// The DB cascade removes invoice rows with the workspace, but not their PDFs.
export async function deleteWorkspaceInvoiceFiles(workspaceId: string) {
  if (!SAFE_ID.test(workspaceId)) {
    throw new Error("Invalid invoice file identifier");
  }
  await fs.rm(path.join(baseDir, workspaceId), { recursive: true, force: true });
}
