import { requireAdmin } from "@/lib/auth/guards";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";
import { applyUpload, previewUpload } from "@/lib/services/ops-service";
import { opsUploadModeSchema } from "@/lib/validators/ops";
import { badRequest, mapServiceError, ok } from "@/lib/http";

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const access = await requireAdmin(request.headers);
  if (access.response) return access.response;

  try {
    const form = await request.formData();
    const kind = form.get("kind");
    const file = form.get("file");
    if (kind !== "anhang2" && kind !== "hybrid") return badRequest("Unknown dataset kind");
    if (!(file instanceof File)) return badRequest("Missing Excel file");
    if (!file.name.toLowerCase().endsWith(".xlsx")) return badRequest("File must be an .xlsx file");
    if (file.size > MAX_BYTES) return badRequest("File is larger than 10 MB");

    const mode = opsUploadModeSchema.safeParse(form.get("mode") ?? "preview");
    if (!mode.success) return badRequest("Unknown upload mode");

    const bytes = Buffer.from(await file.arrayBuffer());
    if (mode.data === "preview") return ok({ preview: await previewUpload(kind, bytes, file.name) });

    const userId = access.user!.id;
    const result = await applyUpload(kind, bytes, file.name, userId);

    await logAuditEvent({
      actorUserId: userId,
      action: "ops_dataset_uploaded",
      resourceType: "ops_dataset",
      resourceId: `${kind}:${result.year}`,
      metadata: {
        kind,
        year: result.year,
        fileName: file.name,
        rowCount: result.rowCount,
        counts: result.report?.counts ?? null,
      },
      ...(await getRequestAuditContext()),
    });

    return ok({ result });
  } catch (error) {
    return mapServiceError(error);
  }
}
