"use server";

import { revalidatePath } from "next/cache";
import {
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "@/lib/api/client";
import { ROUTES } from "@/lib/routes";

export async function markNotificationReadAction(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await markAdminNotificationRead(id);
  revalidatePath(ROUTES.notifications);
  revalidatePath(ROUTES.admin);
}

export async function markAllNotificationsReadAction() {
  await markAllAdminNotificationsRead();
  revalidatePath(ROUTES.notifications);
  revalidatePath(ROUTES.admin);
}
