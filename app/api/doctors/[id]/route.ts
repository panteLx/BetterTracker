import { requireCaseDirectoryWriteApi } from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";
import { deleteDoctor, updateDoctor } from "@/lib/services/doctor-service";
import { doctorSchema } from "@/lib/validators/doctor";
import { mapServiceError, ok, parseRequestJson } from "@/lib/http";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await requireCaseDirectoryWriteApi(request.headers);
  if (access.response) return access.response;

  try {
    const item = await updateDoctor(id, doctorSchema.parse(await parseRequestJson(request)));
    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "doctor_updated",
      resourceType: "doctor",
      resourceId: id,
      metadata: item,
      ...(await getRequestAuditContext()),
    });
    return ok({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await requireCaseDirectoryWriteApi(request.headers);
  if (access.response) return access.response;

  try {
    await deleteDoctor(id);
    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "doctor_deleted",
      resourceType: "doctor",
      resourceId: id,
      ...(await getRequestAuditContext()),
    });
    return ok({ ok: true });
  } catch (error) {
    return mapServiceError(error);
  }
}
