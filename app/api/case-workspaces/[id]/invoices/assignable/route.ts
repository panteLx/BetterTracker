import { requireCaseWorkspaceReadAccess } from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logReadAuditEvent, mergeCaseFileIds } from "@/lib/audit-log";
import { listAssignableCaseFiles } from "@/lib/services/case-invoice-service";
import { invoiceTypeSchema } from "@/lib/validators/case-invoice";
import { mapServiceError, ok } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = await requireCaseWorkspaceReadAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const invoiceType = invoiceTypeSchema.parse(
      new URL(request.url).searchParams.get("invoiceType")
    );
    const items = await listAssignableCaseFiles(id, invoiceType);
    await logReadAuditEvent({
      actorUserId: access.user!.id,
      action: "case_invoices_assignable_listed",
      resourceType: "case_workspace",
      resourceId: id,
      metadata: { workspaceId: id, caseFileIds: items.map((file) => file.id) },
      mergeMetadata: mergeCaseFileIds,
      ...(await getRequestAuditContext()),
    });
    return ok({ items });
  } catch (error) {
    return mapServiceError(error);
  }
}
