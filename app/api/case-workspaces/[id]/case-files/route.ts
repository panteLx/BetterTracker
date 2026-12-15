import {
  requireCaseWorkspaceContentCreateAccess,
  requireCaseWorkspaceReadAccess,
} from "@/lib/auth/case-workspace-guards";
import { getRequestAuditContext, logAuditEvent, logReadAuditEvent } from "@/lib/audit-log";
import {
  createCaseFile,
  listCaseFiles,
  type CaseFileFilters,
} from "@/lib/services/case-file-service";
import { created, ok, mapServiceError, parseRequestJson } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = await requireCaseWorkspaceReadAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const { searchParams } = new URL(request.url);
    const pageParam = Number(searchParams.get("page"));
    const filters: CaseFileFilters = {
      status: (searchParams.get("status") as CaseFileFilters["status"]) || undefined,
      caseType: (searchParams.get("caseType") as CaseFileFilters["caseType"]) || undefined,
      batchId: searchParams.get("batchId") || undefined,
      q: searchParams.get("q") || undefined,
      submittedFrom: searchParams.get("submittedFrom") || undefined,
      submittedTo: searchParams.get("submittedTo") || undefined,
      archived: searchParams.get("archived") === "true" || undefined,
      page: Number.isFinite(pageParam) && pageParam > 0 ? pageParam : undefined,
      sortKey: (searchParams.get("sortKey") as CaseFileFilters["sortKey"]) || undefined,
      sortDir: (searchParams.get("sortDir") as CaseFileFilters["sortDir"]) || undefined,
    };

    const data = await listCaseFiles(id, filters, access.workspaceAccess!.permission);

    // Never log the search text itself (typically a patient name); the opaque ids of
    // the returned case files identify what was disclosed.
    if (filters.q) {
      const ids = data.items.map((item) => item.id);
      await logReadAuditEvent({
        actorUserId: access.user!.id,
        action: "case_file_searched",
        resourceType: "case_workspace",
        resourceId: id,
        metadata: { workspaceId: id, caseFileIds: ids },
        windowMs: 60_000,
        mergeMetadata: (existing, incoming) => {
          const prev = (existing as { caseFileIds?: string[] } | null)?.caseFileIds ?? [];
          const next = (incoming as { caseFileIds: string[] }).caseFileIds;
          return {
            workspaceId: id,
            caseFileIds: [...new Set([...prev, ...next])].slice(0, 500),
          };
        },
        ...(await getRequestAuditContext()),
      });
    }

    return ok(data);
  } catch (error) {
    return mapServiceError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = await requireCaseWorkspaceContentCreateAccess(request.headers, id);
  if (access.response) return access.response;

  try {
    const body = await parseRequestJson<unknown>(request);
    const caseFile = await createCaseFile(id, body, access.user!.id);

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "case_file_created",
      resourceType: "case_file",
      resourceId: caseFile.id,
      metadata: { workspaceId: id, caseType: caseFile.caseType },
      ...(await getRequestAuditContext()),
    });

    return created({ item: caseFile });
  } catch (error) {
    return mapServiceError(error);
  }
}
