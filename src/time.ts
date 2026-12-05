// Formatting times for the model.

/**
 * A time as ISO 8601 with the local offset, e.g. "2026-12-10T09:00:00+01:00".
 * toISOString() would give UTC ("08:00:00Z"), and a model reading that back
 * could tell the user the wrong hour.
 */
export function toLocalIso(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");
  // getTimezoneOffset is minutes *behind* UTC, so +01:00 comes back as -60.
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`
  );
}
