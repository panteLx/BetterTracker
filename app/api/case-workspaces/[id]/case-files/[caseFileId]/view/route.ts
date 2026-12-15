import { requireCaseWorkspaceReadAccess } from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logReadAuditEvent } from "@/lib/audit-log";
import { getCaseFileById } from "@/lib/services/case-file-service";
import { notFound, ok, mapServiceError } from "@/lib/http";

/** Beacon fired when a case file's detail sheet opens; records the read access. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; caseFileId: string }> }
) {
  const { id, caseFileId } = await context.params;
  const access = await requireCaseWorkspaceReadAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const caseFile = await getCaseFileById(id, caseFileId);
    if (!caseFile) return notFound("Case file not found");

    await logReadAuditEvent({
      actorUserId: access.user!.id,
      action: "case_file_viewed",
      resourceType: "case_file",
      resourceId: caseFileId,
      metadata: { workspaceId: id },
      ...(await getRequestAuditContext()),
    });

    return ok({ success: true });
  } catch (error) {
    return mapServiceError(error);
  }
}
