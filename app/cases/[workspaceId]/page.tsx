import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { CasesPageContainer } from "@/components/layout/cases-page-container";
import { CaseBoardClient } from "@/components/cases/case-board-client";
import { requireCaseModuleUser } from "@/lib/auth/session";
import { getCaseWorkspaceAccessForUser, listCaseWorkspacesForUser } from "@/lib/auth/case-workspace-access";
import { listCaseFiles } from "@/lib/services/case-file-service";
import { makeQueryClient } from "@/lib/query-client";
import { parseBoardFilters } from "@/lib/cases/board-filters";

export default async function CaseWorkspaceBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireCaseModuleUser();
  const { workspaceId } = await params;
  const rawSearchParams = await searchParams;
  const urlParams = new URLSearchParams();
  for (const [key, value] of Object.entries(rawSearchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) urlParams.set(key, first);
  }
  const filters = parseBoardFilters(urlParams);

  const access = await getCaseWorkspaceAccessForUser(workspaceId, user.id);
  if (!access) {
    redirect("/cases");
  }

  const queryClient = makeQueryClient();
  await queryClient.prefetchQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => listCaseWorkspacesForUser(user.id).then((items) => ({ items })),
  });
  await queryClient.prefetchQuery({
    queryKey: ["case-files", workspaceId, filters],
    queryFn: () => listCaseFiles(workspaceId, filters, access.permission),
  });

  return (
    <CasesPageContainer user={user} workspaceId={workspaceId} hideHeader>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <CaseBoardClient workspaceId={workspaceId} currentUserId={user.id} />
      </HydrationBoundary>
    </CasesPageContainer>
  );
}
