import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { CasesPageContainer } from "@/components/layout/cases-page-container";
import { SubmissionsClient } from "@/components/cases/submissions-client";
import { getRequestAuditContext, logReadAuditEvent, mergeCaseFileIds } from "@/lib/audit-log";
import { requireCaseModuleUser } from "@/lib/auth/session";
import { getCaseWorkspaceAccessForUser, listCaseWorkspacesForUser } from "@/lib/auth/case-workspace-access";
import { listPvsSubmissionBatches } from "@/lib/services/pvs-submission-service";
import { listInvoices } from "@/lib/services/case-invoice-service";
import { makeQueryClient } from "@/lib/query-client";

export default async function CaseWorkspaceSubmissionsPage({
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

  const queryClient = makeQueryClient();
  await queryClient.prefetchQuery({
    queryKey: ["case-workspaces"],
    queryFn: () => listCaseWorkspacesForUser(user.id).then((items) => ({ items })),
  });
  await queryClient.prefetchQuery({
    queryKey: ["pvs-batches", workspaceId],
    queryFn: () => listPvsSubmissionBatches(workspaceId).then((items) => ({ items })),
  });

  const invoices = await listInvoices(workspaceId);
  await logReadAuditEvent({
    actorUserId: user.id,
    action: "case_invoices_listed",
    resourceType: "case_workspace",
    resourceId: workspaceId,
    metadata: {
      workspaceId,
      caseFileIds: invoices.flatMap((invoice) => invoice.caseFiles.map((file) => file.id)),
    },
    mergeMetadata: mergeCaseFileIds,
    ...(await getRequestAuditContext()),
  });
  queryClient.setQueryData(["case-invoices", workspaceId], { items: invoices });

  return (
    <CasesPageContainer user={user} workspaceId={workspaceId} hideHeader>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <SubmissionsClient workspaceId={workspaceId} />
      </HydrationBoundary>
    </CasesPageContainer>
  );
}
