import { requireFreshSession } from "@/lib/auth/fresh-session";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { requireAdmin, requireSuperAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { badRequest, conflict, forbidden, notFound, ok, serverError } from "@/lib/http";
import { parseRequestJson } from "@/lib/http";
import { getRequestAuditContext, logAuditEvent } from "@/lib/audit-log";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email())
  .pipe(z.string().max(320));

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = await requireAdmin(request.headers);
  if (access.response) return access.response;

  try {
    const body = await parseRequestJson<{
      name?: string;
      email?: string;
      role?: "user" | "admin" | "superadmin";
      canAccessTrackers?: boolean;
      canAccessCases?: boolean;
    }>(request);

    const existingRows = await db.select().from(user).where(eq(user.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) return notFound("User not found");

    if (body.role && access.user!.role !== "superadmin") {
      return badRequest("Only superadmins can change roles");
    }

    if (body.role && body.role !== existing.role) {
      const fresh = await requireFreshSession(request.headers);
      if (fresh) return fresh;
    }

    if (existing.role !== "user" && access.user!.role !== "superadmin") {
      return badRequest("Admins can only edit regular users");
    }

    let email = existing.email;
    if (body.email !== undefined) {
      const parsed = emailSchema.safeParse(body.email);
      if (!parsed.success) return badRequest("Invalid email address");
      email = parsed.data;
    }
    const emailChanged = email !== existing.email;

    if (emailChanged) {
      const taken = await db
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.email, email), ne(user.id, id)))
        .limit(1);
      if (taken[0]) return conflict("Email is already in use");
    }

    const [updated] = await db
      .update(user)
      .set({
        name: body.name?.trim() ?? existing.name,
        email,
        role: body.role ?? existing.role,
        canAccessTrackers: body.canAccessTrackers ?? existing.canAccessTrackers,
        canAccessCases: body.canAccessCases ?? existing.canAccessCases,
        updatedAt: new Date(),
      })
      .where(eq(user.id, id))
      .returning();

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "admin_user_updated",
      resourceType: "user",
      resourceId: id,
      severity: emailChanged ? "warning" : "info",
      metadata: emailChanged
        ? { ...body, email, previousEmail: existing.email }
        : body,
      ...(await getRequestAuditContext()),
    });

    return ok({ item: updated });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const access = await requireSuperAdmin(request.headers);
  if (access.response) return access.response;
  const fresh = await requireFreshSession(request.headers);
  if (fresh) return fresh;

  if (access.user!.id === id) {
    return forbidden("Cannot delete your own account");
  }

  try {
    const existingRows = await db.select().from(user).where(eq(user.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) return notFound("User not found");

    if (existing.role === "superadmin") {
      return forbidden("Superadmins cannot be deleted. Remove the superadmin role first.");
    }

    await db.delete(user).where(eq(user.id, id));

    await logAuditEvent({
      actorUserId: access.user!.id,
      action: "admin_user_deleted",
      resourceType: "user",
      resourceId: id,
      metadata: { name: existing.name, email: existing.email },
      severity: "warning",
      ...(await getRequestAuditContext()),
    });

    return ok({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
