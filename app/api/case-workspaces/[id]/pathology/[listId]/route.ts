import {
  requireCaseWorkspaceContentCreateAccess,
  requireCaseWorkspaceReadAccess,
} from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent, logReadAuditEvent } from "@/lib/audit-log";
import {
  deletePathologyList,
  getPathologyList,
  setPathologyListArchived,
} from "@/lib/services/pathology-service";
import { archiveListSchema } from "@/lib/validators/pathology";
import { mapServiceError, ok, parseRequestJson } from "@/lib/http";

type Context = { params: Promise<{ id: string; listId: string }> };

export async function GET(request: Request, context: Context) {
  const { id, listId } = await context.params;
  const access = await requireCaseWorkspaceReadAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const item = await getPathologyList(id, listId);
    await logReadAuditEvent({
      actorUserId: access.user!.id,
      action: "pathology_list_viewed",
      resourceType: "pathology_list",
      resourceId: listId,
      metadata: { workspaceId: id },
      ...(await getRequestAuditContext()),
    });
    return ok({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const { id, listId } = await context.params;
  const access = await requireCaseWorkspaceContentCreateAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const { isArchived } = archiveListSchema.parse(await parseRequestJson<unknown>(request));
    const item = await setPathologyListArchived(id, listId, isArchived);

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "pathology_list_archived",
      resourceType: "pathology_list",
      resourceId: listId,
      metadata: { isArchived },
      ...(await getRequestAuditContext()),
    });

    return ok({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id, listId } = await context.params;
  const access = await requireCaseWorkspaceContentCreateAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const { entryCount } = await deletePathologyList(id, listId);

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "pathology_list_deleted",
      resourceType: "pathology_list",
      resourceId: listId,
      metadata: { entryCount },
      ...(await getRequestAuditContext()),
    });

    return ok({ success: true });
  } catch (error) {
    return mapServiceError(error);
  }
}
