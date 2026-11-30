"use server";

import { actionInvalid, type ActionStatusResponse } from "@/lib/security/action-response";
import { requireAuth } from "@/lib/security/auth-guards";
import { toActionResponse } from "@/lib/security/errors";
import { PageQuerySchema, type PageQueryInput } from "@/lib/validation/schemas";

import { markAllNotificationsRead, markNotificationRead } from "./mutations";
import {
  getNotificationsPaginated,
  getUnreadNotificationCount,
  getUnreadNotifications,
  type NotificationRow,
} from "./queries";
import {
  NotificationMarkReadSchema,
  UnreadNotificationsSchema,
  type NotificationMarkReadPayloadInput,
  type UnreadNotificationsPayloadInput,
} from "./schemas";

export async function getNotificationsPaginatedAction(params: PageQueryInput): Promise<{
  rows: NotificationRow[];
  nextCursor: string | null;
}> {
  const session = await requireAuth();

  const parsed = PageQuerySchema.safeParse(params);
  if (!parsed.success) {
    throw new Error("Invalid query parameters");
  }

  return getNotificationsPaginated(session.id, parsed.data);
}

export async function getUnreadNotificationCountAction(): Promise<number> {
  const session = await requireAuth();
  return getUnreadNotificationCount(session.id);
}

export async function getUnreadNotificationsAction(
  params: UnreadNotificationsPayloadInput = {},
): Promise<NotificationRow[]> {
  const session = await requireAuth();

  const parsed = UnreadNotificationsSchema.safeParse(params);
  if (!parsed.success) {
    throw new Error("Invalid parameters");
  }

  return getUnreadNotifications(session.id, parsed.data.limit);
}

export async function markNotificationReadAction(
  payload: NotificationMarkReadPayloadInput,
): Promise<ActionStatusResponse> {
  const session = await requireAuth();

  const parsed = NotificationMarkReadSchema.safeParse(payload);
  if (!parsed.success) {
    return actionInvalid("notification");
  }

  try {
    await markNotificationRead(parsed.data.notificationId, session.id);
    return { success: true };
  } catch (error) {
    return toActionResponse(error, "mark notification as read");
  }
}

export async function markAllNotificationsReadAction(): Promise<ActionStatusResponse> {
  const session = await requireAuth();

  try {
    await markAllNotificationsRead(session.id);
    return { success: true };
  } catch (error) {
    return toActionResponse(error, "mark notifications as read");
  }
}
