// Pure Network Control rules (no Cloudflare APIs) so they can be unit-tested in Node.
// Billing month = calendar month in Bangladesh time (UTC+6, no daylight saving).
// A customer must have paid the current month by the due day (default the 10th). Before the due day, last month is enough.
export const TZ_OFFSET_MS = 6 * 3600e3;
const pad = (n) => String(n).padStart(2, "0");
export const validYm = (s) => typeof s === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(s);
export function dhakaNow(ms) { const d = new Date(ms + TZ_OFFSET_MS); return { ym: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`, day: d.getUTCDate() }; }
export function addMonths(ym, n) { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; }
export function monthDiff(a, b) { const [ay, am] = a.split("-").map(Number), [by, bm] = b.split("-").map(Number); return (ay * 12 + am) - (by * 12 + bm); } // a - b
export function requiredMonth(ms, dueDay) { const { ym, day } = dhakaNow(ms); return day >= dueDay ? ym : addMonths(ym, -1); }
// status: active | expired (unpaid, fee > 0 only) | blocked (manual) | disabled (connection off)
export function customerStatus(c, ms, dueDay) {
  // fee 0 = free connection (the owner's own devices): never expires, only manual block / disable apply.
  const req = requiredMonth(ms, dueDay), behind = Number(c.fee) === 0 ? 0 : Math.max(0, monthDiff(req, c.paid_through));
  const status = !c.enabled ? "disabled" : c.manual_block ? "blocked" : behind > 0 ? "expired" : "active";
  return { status, blocked: status !== "active", behind, required: req };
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
export function validCustomer(b) {
  const name = cleanText(b?.name, 80); if (!name) return { bad: "name" };
  const phone = cleanText(b?.phone, 20); if (phone && !/^[0-9+\- ]{3,20}$/.test(phone)) return { bad: "phone" };
  const fee = Number(b?.fee ?? 0); if (!Number.isInteger(fee) || fee < 0 || fee > 100000) return { bad: "fee" };
  if (!validYm(b?.paid_through)) return { bad: "paid_through" };
  const list = Array.isArray(b?.devices) ? b.devices : []; if (list.length > 8) return { bad: "devices" };
  const devices = [], seen = new Set();
  for (const d of list) { const mac = normMac(d?.mac); if (!mac || seen.has(mac)) return { bad: "mac" }; seen.add(mac); devices.push({ mac, label: cleanText(d?.label, 40) }); }
  return { v: { name, phone, package: cleanText(b?.package, 40), fee, paid_through: b.paid_through, note: cleanText(b?.note, 200), enabled: b?.enabled === false ? 0 : 1, manual_block: b?.manual_block === true ? 1 : 0, devices } };
}
const H = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => H[c]);
