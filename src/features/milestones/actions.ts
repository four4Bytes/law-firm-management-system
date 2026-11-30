"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { logAudit } from "@/features/audit/mutations";
import { getCaseAccessContext, getCaseAssigneeIds } from "@/features/cases/queries";
import { notifyRecipients } from "@/features/notifications/notify";
import { CaseMilestoneStatus, NotificationType } from "@/generated/prisma/browser";
import { isAfterToday, isBeforeToday, toMinuteEpoch } from "@/lib/primitives/date";
import {
  actionConflict,
  actionForbidden,
  actionInvalid,
  actionLocked,
  actionNotFound,
  type ActionDataResponse,
  type ActionStatusResponse,
} from "@/lib/security/action-response";
import { assertRecordPermission, requireAuth } from "@/lib/security/auth-guards";
import { ForbiddenError, isRecordNotFoundError, toActionResponse } from "@/lib/security/errors";
import { can } from "@/lib/security/rbac";

import { createMilestone, deleteMilestone, updateMilestone } from "./mutations";
import {
  getMilestoneAccessContext,
  getMilestoneById,
  getMilestoneRowById,
  getMilestonesPaginated,
  type MilestoneListRow,
  type MilestoneRow,
} from "./queries";
import {
  MilestoneCreatePayloadSchema,
  MilestoneIdSchema,
  MilestoneListQuerySchema,
  MilestoneUpdatePayloadSchema,
  type MilestoneCreatePayloadInput,
  type MilestoneIdInput,
  type MilestoneListQueryInput,
  type MilestoneUpdatePayloadInput,
} from "./schemas";
import {
  describeMilestoneNextSteps,
  isTerminalMilestoneStatus,
  isValidMilestoneStatusTransition,
} from "./status";

export async function getMilestoneRowByIdAction(
  milestoneId: string,
): Promise<{ row: MilestoneRow | null; canUpdate: boolean }> {
  const session = await requireAuth();

  const parsed = MilestoneIdSchema.safeParse({ milestoneId });
  if (!parsed.success) {
    throw new Error("Invalid milestone ID");
  }

  const access = await getMilestoneAccessContext({
    userId: session.id,
    milestoneId: parsed.data.milestoneId,
  });
  if (!can(session.role, "milestone.read", access)) {
    throw new ForbiddenError();
  }

  const row = await getMilestoneRowById(parsed.data.milestoneId);

  return {
    row,
    canUpdate: row !== null && can(session.role, "milestone.update", access),
  };
}

export async function getMilestonesPaginatedAction(params: MilestoneListQueryInput): Promise<{
  rows: MilestoneListRow[];
  nextCursor: string | null;
}> {
  const session = await requireAuth();

  const parsed = MilestoneListQuerySchema.safeParse(params);
  if (!parsed.success) {
    throw new Error("Invalid query parameters");
  }

  const access = await getCaseAccessContext(session.id, parsed.data.caseId);
  assertRecordPermission(session, "milestone.read", access);

  return getMilestonesPaginated(parsed.data);
}

export async function createMilestoneAction(
  payload: MilestoneCreatePayloadInput,
): Promise<ActionDataResponse<{ id: string }>> {
  const session = await requireAuth();

  const parsed = MilestoneCreatePayloadSchema.safeParse(payload);
  if (!parsed.success) return actionInvalid("milestone");

  const { title, description, due_date, status, case_id } = parsed.data;

  try {
    const caseAccess = await getCaseAccessContext(session.id, case_id);
    if (!can(session.role, "milestone.create", caseAccess)) {
      return actionForbidden();
    }

    if (status !== CaseMilestoneStatus.Pending) {
      return actionConflict(
        "Milestones are created as Pending",
        "A new milestone always starts as Pending. Mark it as Done or Cancelled from the case page after creation.",
      );
    }
    if (isBeforeToday(due_date)) {
      return actionConflict(
        "Due date is in the past",
        "A new milestone cannot be due in the past. Choose today or a future date.",
      );
    }

    const milestone = await createMilestone({
      title,
      description: description || undefined,
      due_date,
      status,
      case_id,
      created_by_user_id: session.id,
    });

    after(() =>
      logAudit({
        actorUserId: session.id,
        action: "milestone.created",
        entityType: "Case",
        entityId: case_id,
        details: `Created milestone: "${title}"`,
      }),
    );

    revalidatePath(`/case/${case_id}`);
    revalidatePath("/case");

    return { success: true, data: { id: milestone.id } };
  } catch (error) {
    return toActionResponse(error, "create milestone");
  }
}

export async function updateMilestoneAction(
  payload: MilestoneUpdatePayloadInput,
): Promise<ActionStatusResponse> {
  const session = await requireAuth();

  const parsed = MilestoneUpdatePayloadSchema.safeParse(payload);
  if (!parsed.success) return actionInvalid("milestone");

  const { milestoneId, title, description, due_date, status } = parsed.data;

  try {
    const existing = await getMilestoneById(milestoneId);
    if (!existing) return actionNotFound("Milestone");

    const access = await getMilestoneAccessContext({ userId: session.id, milestoneId });
    if (!can(session.role, "milestone.update", access)) {
      return actionForbidden();
    }

    // Minute precision on both sides, matching the modal: pickers only capture
    // hour and minute, so an exact-millisecond compare would treat a stored
    // value carrying seconds as changed and silently rewrite it.
    const dueDateChanged = toMinuteEpoch(existing.due_date) !== toMinuteEpoch(due_date);
    if (
      existing.title === title &&
      existing.description === (description || null) &&
      !dueDateChanged &&
      existing.status === status
    ) {
      return { success: true };
    }

    const statusChanged = existing.status !== status;

    // Date-reschedule lock, mirroring the consultation booking lock. A terminal
    // milestone is a settled commitment: moving its deadline re-notifies every
    // case assignee and re-arms reminders for work nobody is waiting on.
    // Reopening to `Pending` is exempt because that transition *requires* moving
    // the date forward, so `isTerminalMilestoneStatus` alone would deadlock the
    // only legal way out. Title and description stay editable at every status.
    if (
      dueDateChanged &&
      isTerminalMilestoneStatus(existing.status as CaseMilestoneStatus) &&
      status !== CaseMilestoneStatus.Pending
    ) {
      return actionLocked("Milestone", "Reopen to Pending to change the due date.");
    }

    if (
      (dueDateChanged || statusChanged) &&
      status === CaseMilestoneStatus.Pending &&
      isBeforeToday(due_date)
    ) {
      return actionConflict(
        "Due date is in the past",
        "A pending milestone cannot be due in the past. Choose today or a future date.",
      );
    }
    if (
      (dueDateChanged || statusChanged) &&
      status === CaseMilestoneStatus.Done &&
      isAfterToday(due_date)
    ) {
      return actionConflict(
        "Due date is in the future",
        "A completed milestone cannot be due in the future. Choose today or a past date.",
      );
    }

    if (
      statusChanged &&
      !isValidMilestoneStatusTransition(existing.status as CaseMilestoneStatus, status)
    ) {
      return actionConflict(
        "Invalid status change",
        `Cannot change a milestone from ${existing.status} to ${status}. From ${existing.status}, you can: ${describeMilestoneNextSteps(existing.status as CaseMilestoneStatus)}.`,
      );
    }
    const reopened = statusChanged && status === CaseMilestoneStatus.Pending;
    const resetReminderTiming = dueDateChanged || reopened;

    await updateMilestone(milestoneId, {
      title,
      description: description || undefined,
      due_date,
      status,
      resetReminderTiming,
      expectedStatus: existing.status,
    });

    after(async () => {
      await logAudit({
        actorUserId: session.id,
        action: "milestone.updated",
        entityType: "Case",
        entityId: existing.case_id,
        details: statusChanged
          ? `Changed milestone status from ${existing.status} to ${status}`
          : `Updated milestone: "${title}"`,
      });

      const assigneeIds = await getCaseAssigneeIds(existing.case_id);
      if (assigneeIds.length === 0) return;

      if (existing.status !== status) {
        await notifyRecipients(session.id, {
          userIds: assigneeIds,
          type: NotificationType.MilestoneStatusChanged,
          title: `Milestone status changed: ${title}`,
          message: `Milestone "${title}" status changed from ${existing.status} to ${status}`,
          actionUrl: `/case/${existing.case_id}`,
          caseId: existing.case_id,
          milestoneId: existing.id,
        });
      }

      if (dueDateChanged) {
        await notifyRecipients(
          session.id,
          {
            userIds: assigneeIds,
            type: NotificationType.MilestoneDueDateChanged,
            title: `Milestone rescheduled: ${title}`,
            message: `Milestone "${title}" has been rescheduled.`,
            actionUrl: `/case/${existing.case_id}`,
            caseId: existing.case_id,
            milestoneId: existing.id,
          },
          "reschedule",
        );
      }
    });

    revalidatePath(`/case/${existing.case_id}`);
    revalidatePath("/case");

    return { success: true };
  } catch (error) {
    return mapMilestoneMutationError(error);
  }
}

function mapMilestoneMutationError(error: unknown): ActionStatusResponse {
  // A concurrent status change needs no branch: `toActionResponse` already maps
  // StatusConflictError to the shared "Record changed" envelope.
  if (isRecordNotFoundError(error)) {
    return actionNotFound("Milestone");
  }
  return toActionResponse(error, "update milestone");
}

export async function deleteMilestoneAction(
  payload: MilestoneIdInput,
): Promise<ActionStatusResponse> {
  const session = await requireAuth();

  const parsed = MilestoneIdSchema.safeParse(payload);
  if (!parsed.success) return actionInvalid("milestone");

  const { milestoneId } = parsed.data;

  try {
    const existing = await getMilestoneById(milestoneId);
    if (!existing) return actionNotFound("Milestone");

    const access = await getMilestoneAccessContext({ userId: session.id, milestoneId });
    if (!can(session.role, "milestone.delete", access)) {
      return actionForbidden();
    }

    await deleteMilestone(milestoneId);

    after(() =>
      logAudit({
        actorUserId: session.id,
        action: "milestone.deleted",
        entityType: "Case",
        entityId: existing.case_id,
        details: `Deleted milestone: "${existing.title}"`,
      }),
    );

    revalidatePath(`/case/${existing.case_id}`);
    revalidatePath("/case");

    return { success: true };
  } catch (error) {
    return toActionResponse(error, "delete milestone");
  }
}
