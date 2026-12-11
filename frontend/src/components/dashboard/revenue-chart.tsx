"use client";

import { useId, useState } from "react";
import { BarChartIcon } from "@/components/ui/icons";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import type {
  RevenuePoint,
  RevenueRange,
  RevenueSeries,
} from "@/lib/dashboard/payments";

const RANGES: { id: RevenueRange; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
];

function shortLabel(periodStart: string, range: RevenueRange): string {
  const date = new Date(periodStart);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: range === "monthly" ? undefined : "2-digit",
    month: "short",
    year: range === "monthly" ? "2-digit" : undefined,
    timeZone: "UTC",
  }).format(date);
}

function sumPoints(points: RevenuePoint[]): number {
  return points.reduce((total, point) => total + point.amountMinor, 0);
}

function RevenuePlot({
  points,
  range,
  currency,
}: {
  points: RevenuePoint[];
  range: RevenueRange;
  currency: string;
}) {
  const rawId = useId();
  const gradientId = `revenue-fill-${rawId.replace(/:/g, "")}`;

  const width = 640;
  const height = 220;
  const padding = { top: 16, right: 12, bottom: 30, left: 12 };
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
      <div className="mt-4 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Revenue chart for the ${range} period`}
          className="h-52 w-full sm:h-60"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#103D32" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#103D32" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {gridLines.map((ratio) => {
            const y = padding.top + innerHeight * ratio;
            return (
              <line
                key={ratio}
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#E9EEEB"
                strokeWidth="1"
                strokeDasharray={ratio === 1 ? undefined : "4 5"}
              />
            );
          })}

          {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}

          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke="#103D32"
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
                  fill="#F47735"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                >
                  <title>
                    {shortLabel(point.periodStart, range)}:{" "}
                    {formatMinorCurrency(point.amountMinor, currency)}
                  </title>
                </circle>
              ))
            : null}
        </svg>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-ink/55">
        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <span key={point.periodStart} className="truncate">
              {shortLabel(point.periodStart, range)}
            </span>
          ) : null,
        )}
      </div>

      <figcaption className="sr-only">
        <table>
          <caption>
            Revenue by {range} period in {currency.toUpperCase()}
          </caption>
          <tbody>
            {points.map((point) => (
              <tr key={point.periodStart}>
                <th scope="row">{shortLabel(point.periodStart, range)}</th>
                <td>{formatMinorCurrency(point.amountMinor, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}

export function RevenueChart({
  series,
  currency,
  available,
  emptyMessage,
}: {
  series: RevenueSeries;
  currency: string;
  available: boolean;
  emptyMessage: string;
}) {
  const [range, setRange] = useState<RevenueRange>("daily");
  const points = series[range];
  const hasData = available && points.length > 0;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Revenue analytics</h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            Verified successful payments only. Unverified amounts never count as
            revenue.
          </p>
        </div>

        <div
          role="group"
          aria-label="Revenue period"
          className="inline-flex w-fit rounded-full border border-line bg-ivory p-1"
        >
          {RANGES.map((option) => {
            const active = range === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(option.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-brand text-white shadow-sm"
                    : "text-ink/60 hover:text-brand"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {hasData ? (
        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            {range} collections
          </p>
          <p className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-brand">
            {formatMinorCurrency(sumPoints(points), currency)}
          </p>
          <RevenuePlot points={points} range={range} currency={currency} />
        </div>
      ) : (
        <div className="mt-5 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-ivory/50 px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand shadow-sm ring-1 ring-line">
            <BarChartIcon className="h-5 w-5" />
          </span>
          <p className="mt-4 text-sm font-semibold text-ink">
            No {range} revenue to display
          </p>
          <p className="mt-2 max-w-sm text-xs leading-6 text-ink/60">
            {available
              ? "Verified payments in this range will appear here. No placeholder data is generated."
              : emptyMessage}
          </p>
        </div>
      )}
    </section>
  );
}
