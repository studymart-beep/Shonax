import { NextResponse } from "next/server";
import { serverApiFetchBinary } from "@/lib/api/client";

/**
 * Same-origin proxy for the per-link report export.
 *
 * The browser never supplies a merchant id: the Supabase session is resolved
 * server-side and the backend re-checks ownership of the link.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: { code: "bad_request", message: "Invalid report request." } },
      { status: 400 },
    );
  }

  const result = await serverApiFetchBinary(
    `/api/v1/payment-links/${encodeURIComponent(id)}/export`,
    { method: "POST", body },
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          code: result.code ?? "export_failed",
          message: result.message,
        },
      },
      { status: result.status ?? 400 },
    );
  }

  return new Response(result.data.body, {
    status: 200,
    headers: {
      "Content-Type": result.data.contentType,
      ...(result.data.contentDisposition
        ? { "Content-Disposition": result.data.contentDisposition }
        : {}),
      "Cache-Control": "no-store",
    },
  });
}
