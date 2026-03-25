export interface DateRange {
  start: string;
  end: string;
}

export function toDateInputIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toDateInputUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function utcYesterdayIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return toDateInputUtc(d);
}

export function minIsoDate(a: string, b: string): string {
  return a < b ? a : b;
}

/** Inclusive UTC chunks of at most `chunkDays` days (Metals.dev timeseries limit). */
export function chunkUtcDateRange(start: string, end: string, chunkDays: number): DateRange[] {
  const ranges: DateRange[] = [];
  let current = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);

  while (current <= endDate) {
    const chunkEnd = new Date(current);
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + chunkDays - 1);
    if (chunkEnd > endDate) {
      chunkEnd.setTime(endDate.getTime());
    }

    ranges.push({
      start: toDateInputUtc(current),
      end: toDateInputUtc(chunkEnd)
    });

    current = new Date(chunkEnd);
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return ranges;
}

export function defaultLastDaysUtcRange(dayCount: number): DateRange {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - dayCount);
  return {
    start: toDateInputUtc(start),
    end: toDateInputIso(end)
  };
}
