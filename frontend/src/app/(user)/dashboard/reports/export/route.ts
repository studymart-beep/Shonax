import { serverApiDownload } from "@/lib/api/client";
import { resolveReportRange } from "@/lib/dashboard/report-range";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export async function GET(request: Request) {
  await requireVerifiedUser();

  const url = new URL(request.url);
  const range = resolveReportRange({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });

  const result = await serverApiDownload(
    `/api/v1/reports/export.csv?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`,
  );

  if (!result.ok) {
    return new Response(
      result.reason === "not_configured"
        ? "The shared payment API is not configured for this deployment."
        : result.message,
      {
        status: result.reason === "not_configured" ? 503 : result.status ?? 502,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      },
    );
  }

  return new Response(result.data.body, {
    status: 200,
    headers: {
      "Content-Type": result.data.contentType,
      "Content-Disposition": `attachment; filename="shonax-transactions-${range.fromDate}-${range.toDate}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
