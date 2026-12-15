import {
  requireCaseDirectoryReadApi,
  requireCaseDirectoryWriteApi,
} from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent, logReadAuditEvent } from "@/lib/audit-log";
import { createDoctor, listDoctors } from "@/lib/services/doctor-service";
import { doctorSchema } from "@/lib/validators/doctor";
import { created, mapServiceError, ok, parseRequestJson } from "@/lib/http";

export async function GET(request: Request) {
  const access = await requireCaseDirectoryReadApi(request.headers);
  if (access.response) return access.response;

  try {
    const items = await listDoctors();
    await logReadAuditEvent({
      actorUserId: access.user!.id,
      action: "doctor_directory_viewed",
      resourceType: "doctor_directory",
      ...(await getRequestAuditContext()),
    });
    return ok({ items });
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function POST(request: Request) {
  const access = await requireCaseDirectoryWriteApi(request.headers);
  if (access.response) return access.response;

  try {
    const item = await createDoctor(doctorSchema.parse(await parseRequestJson(request)));
    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "doctor_created",
      resourceType: "doctor",
      resourceId: item.id,
      metadata: item,
      ...(await getRequestAuditContext()),
    });
    return created({ item });
  } catch (error) {
    return mapServiceError(error);
  }
}
