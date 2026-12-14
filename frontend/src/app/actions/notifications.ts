"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api/resources";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { ROUTES } from "@/lib/routes";
import { getVerifiedUser } from "@/lib/supabase/auth";

export type NotificationActionResult = {
  ok: boolean;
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
  updateTag(CACHE_TAGS.notifications);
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
  updateTag(CACHE_TAGS.notifications);
  return {
    ok: true,
    message:
      result.data.updated > 0
        ? `${result.data.updated} notification${result.data.updated === 1 ? "" : "s"} marked as read.`
        : "All notifications were already read.",
  };
}
