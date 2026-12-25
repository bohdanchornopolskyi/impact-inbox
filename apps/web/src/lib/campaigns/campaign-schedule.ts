import { parseApiDate } from "@/lib/format-date";

export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Reads a picker date and time in the browser's time zone. */
export function scheduledAtFromPicker(date: string, time: string): Date {
  return new Date(`${date}T${time}`);
}

export function formatWithTimeZone(
  value: Date | string | null | undefined,
  timeZone = localTimeZone(),
): string {
  const date = parseApiDate(value);
  if (!date) {
    return "—";
  }

  const formatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(date);
  return `${formatted}, ${timeZone}`;
}
