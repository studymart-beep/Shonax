import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/client", () => ({
  markAdminNotificationRead: vi.fn(async () => ({ ok: true, data: { read: true } })),
  markAllAdminNotificationsRead: vi.fn(async () => ({
    ok: true,
    data: { updated: 2 },
  })),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import {
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "@/lib/api/client";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/admin-notifications";

describe("admin notification actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks one notification and revalidates both views", async () => {
    const formData = new FormData();
    formData.set("id", "notification-1");

    await markNotificationReadAction(formData);

    expect(markAdminNotificationRead).toHaveBeenCalledWith("notification-1");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/notifications");
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
  });

  it("ignores a missing id instead of calling the API", async () => {
    await markNotificationReadAction(new FormData());
    expect(markAdminNotificationRead).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("marks every notification read and revalidates", async () => {
    await markAllNotificationsReadAction();
    expect(markAllAdminNotificationsRead).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/notifications");
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
  });
});
