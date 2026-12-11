// Exact end time of a customer's internet (stored as a negative extend_until, see customerStatus in netpolicy.js).
// Allowed range: 2000-01-01 .. 2100-01-01 (UTC, ms).
export const END_MIN = 946684800000, END_MAX = 4102444800000;
export const validEnd = (n) => Number.isFinite(n) && n >= END_MIN && n <= END_MAX;
// New end moment after moving the current end (offAt, ms or null) by `mins` minutes.
// Adding counts from the current end, or from now if that has already passed. Reducing counts from the current end.
// Returns null when the result is outside the allowed range.
export function shiftEnd(offAt, now, mins) {
  const cur = offAt ?? now, at = (mins > 0 ? Math.max(cur, now) : cur) + mins * 60e3;
  return validEnd(at) ? Math.round(at) : null;
}
