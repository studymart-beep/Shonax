"use client";

import { useId, type ReactNode } from "react";
import { BarChartIcon } from "@/components/ui/icons";
import {
  currencyDisplayFor,
  formatMinorCurrency,
  type DisplayFormatOptions,
} from "@/lib/dashboard/format";
import type { RevenuePoint, RevenueRange } from "@/lib/dashboard/payments";

function shortLabel(
  periodStart: string,
  range: RevenueRange,
  format?: DisplayFormatOptions,
): string {
  const date = new Date(periodStart);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(
    format?.language && format.language !== "en" ? format.language : "en-GB",
    {
      day: range === "monthly" ? undefined : "2-digit",
      month: "short",
      year: range === "monthly" ? "2-digit" : undefined,
      timeZone: format?.timezone || "UTC",
    },
  ).format(date);
}

function sumPoints(points: RevenuePoint[]): number {
  return points.reduce((total, point) => total + point.amountMinor, 0);
}

function compactCurrency(
  amountMinor: number,
  currency: string,
  format?: DisplayFormatOptions,
): string {
  const code = currency.toUpperCase();
  try {
    const exponent =
      new Intl.NumberFormat("en-NG", { style: "currency", currency: code })
        .resolvedOptions().maximumFractionDigits ?? 2;
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: code,
      // Naira must show ₦, not the text "NGN" (see formatMinorCurrency).
      currencyDisplay: currencyDisplayFor(code, format?.currencyDisplay),
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(amountMinor / 10 ** exponent);
  } catch {
    return formatMinorCurrency(amountMinor, code, format);
  }
}

function RevenuePlot({
  points,
  range,
  currency,
  format,
}: {
  points: RevenuePoint[];
  range: RevenueRange;
  currency: string;
  format?: DisplayFormatOptions;
}) {
  const rawId = useId();
  const gradientId = `revenue-fill-${rawId.replace(/:/g, "")}`;

  const width = 640;
  const height = 220;
  const padding = { top: 16, right: 12, bottom: 30, left: 52 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;

  const maxValue = Math.max(...points.map((point) => point.amountMinor), 1);

  const coordinates = points.map((point, index) => {
    const x =
      padding.left +
      (points.length === 1
        ? innerWidth / 2
        : (index / (points.length - 1)) * innerWidth);
    const y =
      padding.top +
      innerHeight -
      (Math.max(point.amountMinor, 0) / maxValue) * innerHeight;

    return { x, y, point };
  });

  const linePath = coordinates
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");

  const areaPath =
    coordinates.length > 0
      ? [
          `M ${coordinates[0].x.toFixed(2)} ${(padding.top + innerHeight).toFixed(2)}`,
          ...coordinates.map(({ x, y }) => `L ${x.toFixed(2)} ${y.toFixed(2)}`),
          `L ${coordinates[coordinates.length - 1].x.toFixed(2)} ${(
            padding.top + innerHeight
          ).toFixed(2)}`,
          "Z",
        ].join(" ")
      : "";

  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  const labelEvery = Math.max(1, Math.ceil(points.length / 6));

  return (
    <figure>
      <div className="mt-4 min-w-0 max-w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Sales overview chart for the ${range} period`}
          className="h-52 w-full sm:h-60"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1F9D55" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1F9D55" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {gridLines.map((ratio) => {
            const y = padding.top + innerHeight * ratio;
            const tickValue = Math.round(maxValue * (1 - ratio));
            return (
              <g key={ratio}>
                <line
                  x1={padding.left}
                  x2={width - padding.right}
                  y1={y}
                  y2={y}
                  stroke="#E9EEEB"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : "4 5"}
                />
                <text
                  x={padding.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="rgba(32,40,36,0.55)"
                >
                  {compactCurrency(tickValue, currency, format)}
                </text>
              </g>
            );
          })}

          {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}

          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke="#1F9D55"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {coordinates.length <= 14
            ? coordinates.map(({ x, y, point }) => (
                <circle
                  key={`${point.periodStart}-${x}`}
                  cx={x}
                  cy={y}
                  r="3.5"
                  fill="#1F9D55"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                >
                  <title>
                    {shortLabel(point.periodStart, range, format)}:{" "}
                    {formatMinorCurrency(point.amountMinor, currency, format)}
                  </title>
                </circle>
              ))
            : null}
        </svg>
      </div>

      <div
        className="mt-1 flex min-w-0 items-center justify-between gap-2 overflow-hidden text-[10px] text-ink/55"
        style={{ paddingLeft: "52px" }}
      >
        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <span key={point.periodStart} className="truncate">
              {shortLabel(point.periodStart, range, format)}
            </span>
          ) : null,
        )}
      </div>

      <figcaption className="sr-only">
        <table>
          <caption>
            Sales by {range} period in {currency.toUpperCase()}
          </caption>
          <tbody>
            {points.map((point) => (
              <tr key={point.periodStart}>
                <th scope="row">{shortLabel(point.periodStart, range, format)}</th>
                <td>{formatMinorCurrency(point.amountMinor, currency, format)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}

export function RevenueChart({
  points,
  range,
  periodLabel,
  currency,
  available,
  emptyMessage,
  headerAction,
  format,
}: {
  points: RevenuePoint[];
  range: RevenueRange;
  periodLabel: string;
  currency: string;
  available: boolean;
  emptyMessage: string;
  headerAction?: ReactNode;
  format?: DisplayFormatOptions;
}) {
  const hasData = available && points.length > 0;
  const hasNonZero = points.some((point) => point.amountMinor > 0);

  return (
    <section className="min-w-0 max-w-full rounded-2xl border border-line bg-white p-4 sm:p-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-2.5">
          <BarChartIcon className="h-5 w-5 text-brand-text" />
          <h2 className="text-base font-semibold text-ink">Sales Overview</h2>
        </div>
        {headerAction}
      </div>

      {hasData ? (
        <div className="mt-4">
          <p className="text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
            {formatMinorCurrency(sumPoints(points), currency, format)}
          </p>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            {periodLabel} · Verified successful payments in{" "}
            <span className="font-semibold text-brand-text">{currency.toUpperCase()}</span>.
            Earlier periods are not in this series, so no comparison percentage is
            shown.
          </p>
          <RevenuePlot
            points={points}
            range={range}
            currency={currency}
            format={format}
          />
          {!hasNonZero ? (
            <p className="mt-1 text-xs text-ink/50">
              No verified sales in this period yet — the flat line is the real
              recorded total for each day.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-5 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-ivory/50 px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-text shadow-sm ring-1 ring-line">
            <BarChartIcon className="h-5 w-5" />
          </span>
          <p className="mt-4 text-sm font-semibold text-ink">
            No sales to display for {periodLabel.toLowerCase()}
          </p>
          <p className="mt-2 max-w-sm text-xs leading-6 text-ink/60">
            {available
              ? "Verified payments in this period will appear here. No placeholder data is generated."
              : emptyMessage}
          </p>
        </div>
      )}
    </section>
  );
}
