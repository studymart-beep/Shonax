"use server";

import { revalidatePath } from "next/cache";
import type { NotificationRecord } from "@shonax/backend/contracts";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api/resources";
import { ROUTES } from "@/lib/routes";
import { getVerifiedUser } from "@/lib/supabase/auth";

export type NotificationActionResult = {
  ok: boolean;
  message: string;
};

export type LoadMoreNotificationsResult =
  | {
      ok: true;
      items: NotificationRecord[];
      total: number;
      unreadCount: number;
    }
  | {
      ok: false;
      message: string;
    };

async function guard(): Promise<NotificationActionResult | null> {
  const user = await getVerifiedUser();
  if (!user) {
    return { ok: false, message: "Sign in to manage your notifications." };
  }
  return null;
}

export async function markNotificationReadAction(
  id: string,
): Promise<NotificationActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;

  const result = await markNotificationRead(id);
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "not_found"
          ? "That notification no longer exists."
          : result.message,
    };
  }

  revalidatePath(ROUTES.dashboardNotifications);
  revalidatePath(ROUTES.dashboard);
  return { ok: true, message: "Marked as read." };
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;

  const result = await markAllNotificationsRead();
  if (!result.ok) {
    return { ok: false, message: result.message };
  }

  revalidatePath(ROUTES.dashboardNotifications);
  revalidatePath(ROUTES.dashboard);
  return {
    ok: true,
    message:
      result.data.updated > 0
        ? `${result.data.updated} notification${result.data.updated === 1 ? "" : "s"} marked as read.`
        : "All notifications were already read.",
  };
}

export async function loadMoreNotificationsAction(
  offset: number,
  limit = 50,
): Promise<LoadMoreNotificationsResult> {
  const blocked = await guard();
  if (blocked) return { ok: false, message: blocked.message };

  const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
  const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(limit) || 50)));
  const result = await listNotifications({ limit: safeLimit, offset: safeOffset });
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "not_configured"
          ? "More notifications couldn't be loaded right now. Please try again later."
          : result.message,
    };
  }

  return {
    ok: true,
    items: result.data.items,
    total: result.data.total,
    unreadCount: result.data.unreadCount,
  };
}
