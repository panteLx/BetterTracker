import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { CasesPageContainer } from "@/components/layout/cases-page-container";
import { DoctorsClient } from "@/components/cases/doctors-client";
import { requireCaseModuleUser } from "@/lib/auth/session";
import {
  getCaseWorkspaceAccessForUser,
  hasWorkspacePermission,
  listCaseWorkspacesForUser,
} from "@/lib/auth/case-workspace-access";
import { listDoctors } from "@/lib/services/doctor-service";
import { makeQueryClient } from "@/lib/query-client";

export default async function CaseWorkspaceDoctorsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireCaseModuleUser();
  const { workspaceId } = await params;

  const access = await getCaseWorkspaceAccessForUser(workspaceId, user.id);
  if (!access) {
    redirect("/cases");
  }

  const canEdit = await hasWorkspacePermission(user.id, "write");

  const queryClient = makeQueryClient();
  await queryClient.prefetchQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => listCaseWorkspacesForUser(user.id).then((items) => ({ items })),
  });
  await queryClient.prefetchQuery({
    queryKey: ["doctors"],
    queryFn: () => listDoctors().then((items) => ({ items })),
  });

  return (
    <CasesPageContainer user={user} workspaceId={workspaceId} hideHeader>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <DoctorsClient canEdit={canEdit} />
      </HydrationBoundary>
    </CasesPageContainer>
  );
}
