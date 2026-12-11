export type ReportRangeInput = {
  from: string;
  to: string;
  fromDate: string;
  toDate: string;
};

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function parseDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Resolve the report window from query parameters. Defaults to the last 30
 * days and always produces explicit UTC boundaries for the API.
 */
export function resolveReportRange(input: {
  from?: string;
  to?: string;
}): ReportRangeInput {
  const now = new Date();
  const defaultTo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const defaultFrom = new Date(defaultTo.getTime() - 29 * 24 * 60 * 60 * 1000);

  let from = parseDate(input.from);
  let to = parseDate(input.to);

  if (!from || !to || from.getTime() > to.getTime()) {
    from = defaultFrom;
    to = defaultTo;
  }

  const toEnd = new Date(to.getTime() + 24 * 60 * 60 * 1000 - 1);

  return {
    from: from.toISOString(),
    to: toEnd.toISOString(),
    fromDate: dateOnly(from),
    toDate: dateOnly(to),
  };
}
