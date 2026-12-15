import {
  requireCaseWorkspaceContentCreateAccess,
  requireCaseWorkspaceReadAccess,
} from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent, logReadAuditEvent } from "@/lib/audit-log";
import { deleteInvoice, getInvoice } from "@/lib/services/case-invoice-service";
import { mapServiceError, ok } from "@/lib/http";

type Context = { params: Promise<{ id: string; invoiceId: string }> };

export async function GET(request: Request, context: Context) {
  const { id, invoiceId } = await context.params;
  const access = await requireCaseWorkspaceReadAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const item = await getInvoice(id, invoiceId);
    await logReadAuditEvent({
      actorUserId: access.user!.id,
      action: "case_invoice_viewed",
      resourceType: "case_invoice",
      resourceId: invoiceId,
      metadata: { workspaceId: id, caseFileIds: item.caseFiles.map((file) => file.id) },
      ...(await getRequestAuditContext()),
    });
    return ok({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id, invoiceId } = await context.params;
  const access = await requireCaseWorkspaceContentCreateAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    await deleteInvoice(id, invoiceId, access.user!.id);

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "case_invoice_deleted",
      resourceType: "case_invoice",
      resourceId: invoiceId,
      ...(await getRequestAuditContext()),
    });

    return ok({ success: true });
  } catch (error) {
    return mapServiceError(error);
  }
}
