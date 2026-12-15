import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuthenticatedApi } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { mapServiceError, ok, parseRequestJson } from "@/lib/http";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";

const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
  })
  // Strict on purpose: the email address is not editable (unverified, and
  // owned by the identity provider with OIDC), so an `email` key is rejected.
  .strict();

export async function PATCH(request: Request) {
  const access = await requireAuthenticatedApi(request.headers);
  if (access.response) return access.response;

  try {
    const body = profileUpdateSchema.parse(await parseRequestJson<unknown>(request));
    const { name } = body;
    const userId = access.user!.id;

    await db
      .update(user)
      .set({ name, updatedAt: new Date() })
      .where(eq(user.id, userId));

    await logAuditEvent({
      actorUserId: userId,
      action: "user_profile_updated",
      resourceType: "user",
      resourceId: userId,
      metadata: { name },
      ...(await getRequestAuditContext()),
    });

    return ok({ success: true });
  } catch (error) {
    return mapServiceError(error);
  }
}
