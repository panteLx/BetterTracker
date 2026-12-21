import { requireCaseModuleApi } from "@/lib/auth/case-workspace-guards";
import { getOpsHistory } from "@/lib/services/ops-service";
import { opsHistoryQuerySchema } from "@/lib/validators/ops";
import { mapServiceError, ok } from "@/lib/http";

export async function GET(request: Request) {
  const access = await requireCaseModuleApi(request.headers);
  if (access.response) return access.response;

  try {
    const { code } = opsHistoryQuerySchema.parse({
      code: new URL(request.url).searchParams.get("code") ?? "",
    });
    return ok({ items: await getOpsHistory(code) });
  } catch (error) {
    return mapServiceError(error);
  }
}
