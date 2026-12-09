// Pure Network Control rules (no Cloudflare APIs) so they can be unit-tested in Node.
// Billing month = calendar month in Bangladesh time (UTC+6, no daylight saving).
// A customer must have paid the current month by the due day (default the 10th). Before the due day, last month is enough.
// A customer can also have a FIXED expiry (expire_at, ms): the net then runs until exactly that moment, whatever the monthly rule says.
export const TZ_OFFSET_MS = 6 * 3600e3;
const pad = (n) => String(n).padStart(2, "0");
export const validYm = (s) => typeof s === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(s);
export function dhakaNow(ms) { const d = new Date(ms + TZ_OFFSET_MS); return { ym: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`, day: d.getUTCDate() }; }
export function addMonths(ym, n) { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; }
export function monthDiff(a, b) { const [ay, am] = a.split("-").map(Number), [by, bm] = b.split("-").map(Number); return (ay * 12 + am) - (by * 12 + bm); } // a - b
// Same moment n calendar months later in Bangladesh time (31 Jan + 1 month = 28/29 Feb).
export function addMonthsMs(ms, n) {
  const d = new Date(ms + TZ_OFFSET_MS), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime() - TZ_OFFSET_MS;
}
export const EXPIRE_MIN = 946684800000, EXPIRE_MAX = 4102444800000; // 2000-01-01 .. 2100-01-01 (UTC)
export function requiredMonth(ms, dueDay) { const { ym, day } = dhakaNow(ms); return day >= dueDay ? ym : addMonths(ym, -1); }
// Moment the paid months run out: 00:00 Dhaka time on the due day of the month after paid_through
// (paid through December, due day 10 -> internet stops at 10 January 00:00).
export function paidOffAt(paidThrough, dueDay) { return Date.parse(`${addMonths(paidThrough, 1)}-${pad(dueDay)}T00:00:00+06:00`); }
// status: active | expired (unpaid, fee > 0 only, or fixed expiry passed) | blocked (manual) | disabled (connection off)
// extend_until (ms, optional) = extra time given by hand: an expired customer stays active until then.
// expire_at (ms, optional) = fixed expiry: the net turns off exactly then. It replaces the monthly rule, and also works for fee 0 (trial).
// off_at = when the internet stops if nothing changes (null for free customers without a fixed expiry, who never expire).
export function customerStatus(c, ms, dueDay) {
  const fixed = Number(c.expire_at) || 0;
  // fee 0 = free connection (the owner's own devices): never expires, only manual block / disable apply (unless a fixed expiry is set).
  const free = Number(c.fee) === 0 && !fixed, req = requiredMonth(ms, dueDay);
  const behind = fixed ? (ms >= fixed ? 1 + Math.floor((ms - fixed) / (30 * 86400e3)) : 0) : free ? 0 : Math.max(0, monthDiff(req, c.paid_through));
  const ext = Number(c.extend_until) || 0, extended = behind > 0 && ext > ms;
  const status = !c.enabled ? "disabled" : c.manual_block ? "blocked" : behind > 0 && !extended ? "expired" : "active";
  const off_at = fixed ? Math.max(fixed, ext) : free ? null : Math.max(paidOffAt(c.paid_through, dueDay), ext);
  return { status, blocked: status !== "active", behind, required: req, off_at, extended, fixed: fixed ? 1 : 0 };
}
// New extend_until after giving `days` more: counted from the current off time, or from now if already off.
export function extendBy(c, ms, dueDay, days) { const o = customerStatus(c, ms, dueDay).off_at ?? ms; return Math.max(o, ms) + days * 86400e3; }
const BN_D = "০১২৩৪৫৬৭৮৯", BN_M = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
export const bnNum = (n) => String(n).replace(/[0-9]/g, (d) => BN_D[Number(d)]);
// "৯ জানুয়ারি ২০২৭, রাত ১১:৫৯" (Dhaka time). Used as "... পর্যন্ত চালু", so callers pass off_at - 1 minute (fixed expiry: off_at itself).
export function bnDateTime(ms) {
  const d = new Date(ms + TZ_OFFSET_MS), h = d.getUTCHours(), mi = d.getUTCMinutes();
  const part = h < 4 ? "রাত" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  return `${bnNum(d.getUTCDate())} ${BN_M[d.getUTCMonth()]} ${bnNum(d.getUTCFullYear())}, ${part} ${bnNum(h % 12 || 12)}:${bnNum(pad(mi))}`;
}
// MAC: accepts aa:bb:cc:dd:ee:ff, AA-BB-..., aabb.ccdd.eeff or aabbccddeeff. Rejects all-zero, broadcast and multicast addresses.
export function normMac(s) {
  if (typeof s !== "string") return null;
  const h = s.trim().toLowerCase().replace(/[:\-.\s]/g, "");
  if (!/^[0-9a-f]{12}$/.test(h) || h === "000000000000" || h === "ffffffffffff" || parseInt(h.slice(0, 2), 16) & 1) return null;
  return h.match(/../g).join(":");
}
// OpenWrt dnsmasq lease file: "<expiry> <mac> <ip> <hostname> <client-id>" per line.
export function parseLeases(text, max = 256) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const f = line.trim().split(/\s+/); if (f.length < 3) continue;
    const mac = normMac(f[1]); if (!mac || !/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(f[2])) continue;
    const host = f[3] && f[3] !== "*" ? f[3].replace(/[^\w.\-]/g, "").slice(0, 60) : "";
    out.push({ mac, ip: f[2], host }); if (out.length >= max) break;
  }
  return out;
}
export const cleanText = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
// Customer input check. Returns { v } or { bad: fieldName }.
// expire_at: absent -> undefined (an update keeps the stored value), null / "" -> null (monthly rule), number -> fixed expiry in ms.
export function validCustomer(b) {
  const name = cleanText(b?.name, 80); if (!name) return { bad: "name" };
  const phone = cleanText(b?.phone, 20); if (phone && !/^[0-9+\- ]{3,20}$/.test(phone)) return { bad: "phone" };
  const fee = Number(b?.fee ?? 0); if (!Number.isInteger(fee) || fee < 0 || fee > 100000) return { bad: "fee" };
  if (!validYm(b?.paid_through)) return { bad: "paid_through" };
  let expire_at;
  if (b && "expire_at" in b) {
    if (b.expire_at === null || b.expire_at === "") expire_at = null;
    else { const n = Math.round(Number(b.expire_at)); if (!Number.isFinite(n) || n < EXPIRE_MIN || n > EXPIRE_MAX) return { bad: "expire_at" }; expire_at = n; }
  }
  const list = Array.isArray(b?.devices) ? b.devices : []; if (list.length > 8) return { bad: "devices" };
  const devices = [], seen = new Set();
  for (const d of list) { const mac = normMac(d?.mac); if (!mac || seen.has(mac)) return { bad: "mac" }; seen.add(mac); devices.push({ mac, label: cleanText(d?.label, 40) }); }
  return { v: { name, phone, package: cleanText(b?.package, 40), fee, paid_through: b.paid_through, note: cleanText(b?.note, 200), enabled: b?.enabled === false ? 0 : 1, manual_block: b?.manual_block === true ? 1 : 0, expire_at, devices } };
}
const H = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => H[c]);
