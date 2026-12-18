import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getTranslations } from "next-intl/server";
import { CasesPageContainer } from "@/components/layout/cases-page-container";
import { CaseWorkspaceListClient } from "@/components/cases/case-workspace-list-client";
import { requireCaseModuleUser } from "@/lib/auth/session";
import { listCaseWorkspacesForUser } from "@/lib/auth/case-workspace-access";
import { makeQueryClient } from "@/lib/query-client";

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireCaseModuleUser();
  const { all } = await searchParams;
  const t = await getTranslations("Cases.workspaceList");

  const workspaces = await listCaseWorkspacesForUser(user.id);

  // With a single active workspace the list is just a detour: go straight to
  // its board. `?all=1` (logo, "All workspaces") keeps the list reachable.
  const activeWorkspaces = workspaces.filter((workspace) => workspace.isActive);
  if (all === undefined && activeWorkspaces.length === 1) {
    redirect(`/cases/${activeWorkspaces[0].id}`);
  }

  const queryClient = makeQueryClient();
  queryClient.setQueryData(["case-workspaces"], { items: workspaces });

  return (
    <CasesPageContainer user={user} title={t("title")} description={t("description")}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <CaseWorkspaceListClient />
      </HydrationBoundary>
    </CasesPageContainer>
  );
}
