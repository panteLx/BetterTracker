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
  input: LogInput & { actorUserId: string; windowMs?: number }
) {
  const cutoff = new Date(Date.now() - (input.windowMs ?? 5 * 60_000));
  const recent = await db
    .select({ id: auditLogs.id })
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
  if (recent.length > 0) return;
  await logAuditEvent(input);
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
