const TIME_ZONE = "Europe/Berlin";

export function currentOpsYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: TIME_ZONE }).format(now));
}

/** Previous, current and next calendar year (Europe/Berlin). */
export function opsYearWindow(now: Date = new Date()): number[] {
  const year = currentOpsYear(now);
  return [year - 1, year, year + 1];
}

/** The year whose Hybrid-DRG list applies to `year`: its own, else the nearest earlier one, else none. */
export function resolveHybridYear(year: number, yearsWithHybrid: number[]): number | null {
  if (yearsWithHybrid.includes(year)) return year;
  const earlier = yearsWithHybrid.filter((y) => y < year);
  return earlier.length > 0 ? Math.max(...earlier) : null;
}
