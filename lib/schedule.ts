import { SITE } from "@/lib/site";

const nairobiClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: SITE.timeZone,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function nairobiWallTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return "";
  const parts = Object.fromEntries(nairobiClock.formatToParts(date).map(({ type, value }) => [type, value]));
  if (!parts.year) return "";
  return parts.year.padStart(4, "0") + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
}

export function parseNairobiWallTime(input: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const date = new Date(input + ":00+03:00");
  if (!Number.isFinite(date.valueOf()) || nairobiWallTime(date.toISOString()) !== input) return null;
  return date.toISOString();
}
