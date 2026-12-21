import { requireCaseModuleApi } from "@/lib/auth/case-workspace-guards";
import { getOpsChanges } from "@/lib/services/ops-service";
import { opsChangesQuerySchema } from "@/lib/validators/ops";
import { mapServiceError, ok } from "@/lib/http";

export async function GET(request: Request) {
  const access = await requireCaseModuleApi(request.headers);
  if (access.response) return access.response;

  try {
    const { year } = opsChangesQuerySchema.parse({
      year: new URL(request.url).searchParams.get("year") ?? undefined,
    });
    return ok(await getOpsChanges(year));
  } catch (error) {
    return mapServiceError(error);
  }
}
