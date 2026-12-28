export function localDay(now: Date): string {
  return new Temporal.PlainDate(now.getFullYear(), now.getMonth() + 1, now.getDate()).toString()
}
