import { requireCaseWorkspaceContentCreateAccess } from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";
import { setInvoiceCompleted } from "@/lib/services/case-invoice-service";
import { setInvoiceCompletedSchema } from "@/lib/validators/case-invoice";
import { mapServiceError, ok, parseRequestJson } from "@/lib/http";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  const { id, invoiceId } = await context.params;
  const access = await requireCaseWorkspaceContentCreateAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const body = await parseRequestJson<unknown>(request);
    const { completed } = setInvoiceCompletedSchema.parse(body);

    const item = await setInvoiceCompleted(id, invoiceId, completed);

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "case_invoice_completed_set",
      resourceType: "case_invoice",
      resourceId: invoiceId,
      metadata: { completed },
      ...(await getRequestAuditContext()),
    });

    return ok({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}
