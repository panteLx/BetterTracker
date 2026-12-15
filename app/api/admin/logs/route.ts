import { and, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { requireAdmin, requireSuperAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { auditLogs, user } from "@/lib/db/schema";
import { ok, serverError } from "@/lib/http";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";

const LEGACY_PATIENT_KEYS = ["patientName", "dateOfBirth", "fileNumber"];

// Older case_file_* rows still hold the full case file; hide patient fields
// when reading so admins never see them. The stored rows are not modified.
function redactPatientData(action: string, metadataJson: string | null) {
  if (!metadataJson || !action.startsWith("case_file_")) return metadataJson;
  try {
    const parsed = JSON.parse(metadataJson);
    if (parsed && typeof parsed === "object") {
      for (const key of LEGACY_PATIENT_KEYS) delete parsed[key];
    }
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const access = await requireAdmin(request.headers);
  if (access.response) return access.response;

  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");
    const severity = searchParams.get("severity");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const actor = searchParams.get("actor");
    const resource = searchParams.get("resource")?.trim();

    const filters = [];
    if (action) filters.push(like(auditLogs.action, `%${action}%`));
    if (severity) filters.push(eq(auditLogs.severity, severity as typeof auditLogs.severity.enumValues[number]));
    if (from) filters.push(gte(auditLogs.createdAt, new Date(from)));
    if (to) filters.push(lte(auditLogs.createdAt, new Date(`${to}T23:59:59`)));
    if (actor) filters.push(like(user.email, `%${actor}%`));
    // Matches the resource itself or an id listed in metadata (e.g. case files returned by a search).
    if (resource) {
      filters.push(
        or(
          eq(auditLogs.resourceId, resource),
          like(auditLogs.metadataJson, `%"${resource.replace(/[%_"\\]/g, "")}"%`)
        )!
      );
    }

    const items = await db
      .select({
        id: auditLogs.id,
        actorUserId: auditLogs.actorUserId,
        actorUserName: user.name,
        actorUserEmail: user.email,
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        resourceId: auditLogs.resourceId,
        severity: auditLogs.severity,
        metadataJson: auditLogs.metadataJson,
        ipAddress: auditLogs.ipAddress,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(user, eq(user.id, auditLogs.actorUserId))
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(500);

    return ok({
      items: items.map((item) => ({
        ...item,
        metadataJson: redactPatientData(item.action, item.metadataJson),
      })),
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(request: Request) {
  const access = await requireSuperAdmin(request.headers);
  if (access.response) return access.response;

  try {
    const cleared = await db.delete(auditLogs).returning({ id: auditLogs.id });
    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "audit_logs_cleared",
      resourceType: "audit_log",
      severity: "critical",
      metadata: { deletedCount: cleared.length },
      ...(await getRequestAuditContext()),
    });
    return ok({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
