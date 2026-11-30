"use server";

import { getCaseAccessContext } from "@/features/cases/queries";
import { getConsultationAccessContext } from "@/features/consultations/queries";
import { requireAuth, requirePermission } from "@/lib/security/auth-guards";
import { ForbiddenError } from "@/lib/security/errors";
import { can } from "@/lib/security/rbac";

import { AuditLogRow, getAuditLogPaginated, getEntityActivityLogPaginated } from "./queries";
import {
  AuditLogListQuerySchema,
  EntityActivityLogListQuerySchema,
  type AuditLogListQueryPayloadInput,
  type EntityActivityLogListQueryPayloadInput,
} from "./schemas";

export async function getAuditLogAction(
  params: AuditLogListQueryPayloadInput,
): Promise<{ rows: AuditLogRow[]; nextCursor: string | null }> {
  await requirePermission("activity.read");

  const parsed = AuditLogListQuerySchema.safeParse(params);
  if (!parsed.success) throw new Error("Invalid query parameters");

  return getAuditLogPaginated(parsed.data);
}

export async function getEntityActivityLogAction(
  params: EntityActivityLogListQueryPayloadInput,
): Promise<{ rows: AuditLogRow[]; nextCursor: string | null }> {
  const session = await requireAuth();

  const parsed = EntityActivityLogListQuerySchema.safeParse(params);
  if (!parsed.success) throw new Error("Invalid query parameters");

  const { entityType, entityId } = parsed.data;
  if (entityType === "Case") {
    const access = await getCaseAccessContext(session.id, entityId);
    if (!can(session.role, "case.activity.read", access)) throw new ForbiddenError();
  } else if (entityType === "Consultation") {
    const access = await getConsultationAccessContext(session.id, entityId);
    if (!can(session.role, "consultation.activity.read", access)) throw new ForbiddenError();
  } else {
    throw new Error("Invalid entity type");
  }

  return getEntityActivityLogPaginated(parsed.data);
}
