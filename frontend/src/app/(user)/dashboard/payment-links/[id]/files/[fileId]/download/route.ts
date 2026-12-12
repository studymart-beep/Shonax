import { NextResponse } from "next/server";
import { getPaymentLinkFileDownload } from "@/lib/api/resources";
import { paymentLinkDetailRoute } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

/**
 * Redirects an authenticated merchant to a short-lived signed storage URL.
 * The backend re-checks link ownership on every request; the frontend never
 * sees a storage object path or service credentials.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; fileId: string }> },
) {
  await requireVerifiedUser();
  const { id, fileId } = await context.params;
  const result = await getPaymentLinkFileDownload(id, fileId);

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`${paymentLinkDetailRoute(id)}?error=file`, _request.url),
    );
  }

  const response = NextResponse.redirect(result.data.url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
