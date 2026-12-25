import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseServerClient: async () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "test-admin-token" } },
      }),
    },
  }),
}));

import {
  getAdminNotifications,
  isAccessDenied,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "@/lib/api/client";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("admin notification API client", () => {
  beforeEach(() => {
    process.env.SHONAX_API_URL = "https://api.example.com";
    vi.unstubAllGlobals();
  });

  it("sends the admin bearer token and paginates the list", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: { items: [], total: 0, unreadCount: 0 },
        meta: { requestId: "req-1" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getAdminNotifications({ limit: 20, offset: 40 });

    expect(result.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://api.example.com/api/v1/admin/notifications?limit=20&offset=40",
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-admin-token",
    );
  });

  it("surfaces a 403 instead of throwing and marks it as access denied", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          { error: { code: "forbidden", message: "Administrator role required." } },
          403,
        ),
      ),
    );

    const result = await getAdminNotifications();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.message).toBe("Administrator role required.");
      expect(isAccessDenied(result)).toBe(true);
    }
  });

  it("reports an unreachable API as a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const result = await getAdminNotifications();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("network_error");
  });

  it("fails closed when no backend is configured", async () => {
    delete process.env.SHONAX_API_URL;
    delete process.env.NEXT_PUBLIC_API_URL;

    const result = await getAdminNotifications();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("backend_not_configured");
  });

  it("posts single and bulk read operations", async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      expect((init.headers as Record<string, string>).Authorization).toBe(
        "Bearer test-admin-token",
      );
      return jsonResponse(
        url.endsWith("/read-all") ? { data: { updated: 2 } } : { data: { read: true } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await markAdminNotificationRead("notification-1");
    await markAllAdminNotificationsRead();

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe(
      "https://api.example.com/api/v1/admin/notifications/notification-1/read",
    );
    expect(calls[0][1].method).toBe("POST");
    expect(calls[0][1].body).toBe("{}");
    expect(calls[1][0]).toBe(
      "https://api.example.com/api/v1/admin/notifications/read-all",
    );
    expect(calls[1][1].method).toBe("POST");
  });
});
