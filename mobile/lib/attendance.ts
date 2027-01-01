export type ClockRow = { id: string; clock_in: string; clock_out: string | null };
export function attendanceKey(user: string, site: string, last: string | null) {
  return ["attendance", user, site, last ?? "first"].join(":");
}
export function clockState(open: ClockRow[], previous: ClockRow[]) {
  if (
    open.length > 1 ||
    previous.length > 1 ||
    open.some((r) => !r.id || r.clock_out !== null || !Number.isFinite(Date.parse(r.clock_in))) ||
    previous.some((r) => !r.id || !r.clock_out || !Number.isFinite(Date.parse(r.clock_out)))
  )
    throw Error("Clock records require review");
  return { open: open[0] ?? null, previous: previous[0]?.id ?? null };
}
