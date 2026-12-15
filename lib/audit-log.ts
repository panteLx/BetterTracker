import { headers } from "next/headers";
import { and, eq, gte, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema";
import { resolveClientIp } from "@/lib/client-ip";

type LogInput = {
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  severity?: "info" | "warning" | "error" | "critical";
  metadata?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  isUserVisible?: boolean;
};

export async function logAuditEvent(input: LogInput) {
  await db.insert(auditLogs).values({
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    severity: input.severity ?? "info",
    metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    isUserVisible: input.isUserVisible ?? false,
  });
}

/**
 * Logs a read access, skipping it if the same actor already read the same
 * resource within `windowMs` (refetches, keystroke searches, SSR + API).
 * Metadata must never contain patient data or search text.
 */
export async function logReadAuditEvent(
  input: LogInput & {
    actorUserId: string;
    windowMs?: number;
    /** Combines the stored metadata of a recent duplicate with the new one instead of dropping it. */
    mergeMetadata?: (existing: unknown, incoming: unknown) => unknown;
  }
) {
  const cutoff = new Date(Date.now() - (input.windowMs ?? 5 * 60_000));
  const recent = await db
    .select({ id: auditLogs.id, metadataJson: auditLogs.metadataJson })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.actorUserId, input.actorUserId),
        eq(auditLogs.action, input.action),
        input.resourceId
          ? eq(auditLogs.resourceId, input.resourceId)
          : isNull(auditLogs.resourceId),
        gte(auditLogs.createdAt, cutoff)
      )
    )
    .limit(1);
  if (recent.length > 0) {
    if (input.mergeMetadata) {
      let existing: unknown = null;
      try {
        existing = recent[0].metadataJson ? JSON.parse(recent[0].metadataJson) : null;
      } catch {}
      await db
        .update(auditLogs)
        .set({ metadataJson: JSON.stringify(input.mergeMetadata(existing, input.metadata)) })
        .where(eq(auditLogs.id, recent[0].id));
    }
    return;
  }
  await logAuditEvent(input);
}

/** mergeMetadata for read events that list case file ids: unions the ids, keeps the rest from the newer event. */
export function mergeCaseFileIds(existing: unknown, incoming: unknown) {
  const prev = (existing as { caseFileIds?: string[] } | null)?.caseFileIds ?? [];
  const next = incoming as { caseFileIds: string[] };
  return { ...next, caseFileIds: [...new Set([...prev, ...next.caseFileIds])].slice(0, 500) };
}

export async function getRequestAuditContext() {
  const headerStore = await headers();
  return getAuditContextFromHeaders(headerStore);
}

export function getAuditContextFromHeaders(headerStore: Headers | null | undefined) {
  return {
    ipAddress: resolveClientIp(headerStore),
    userAgent: headerStore?.get("user-agent") ?? null,
  };
}
