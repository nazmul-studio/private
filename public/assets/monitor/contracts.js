/**
 * ROUTER MONITOR: every shared type, in one place. The Worker (src/monitor.ts) imports the same types from this file.
 * The page only talks to a RouterMonitorProvider and a UserDirectory (see provider.js), never to the router.
 */

/**
 * @typedef {'HTTPS'|'HTTP'|'QUIC'} Protocol
 * @typedef {'allowed'|'blocked'} Action
 *
 * @typedef {Object} LogEntry
 * @property {string} id
 * @property {number} timestamp   ms since 1970
 * @property {string|null} userName  from the UserDirectory; null when the MAC has no name
 * @property {string} deviceIp
 * @property {string} mac
 * @property {string} domain      TLS server name or HTTP Host. For QUIC (encrypted name) this is the server's IP address
 * @property {string|null} app    app id from apps.js
 * @property {string|null} category
 * @property {Protocol} protocol
 * @property {Action} action
 * @property {string} [ruleId]    rule that blocked it (a rule id, or a protection switch id such as 'vpnServices', 'doh', 'quic')
 * @property {number} [hits]      identical connections merged into this entry
 *
 * @typedef {Object} LogFilter
 * @property {string} [user]      user id
 * @property {string} [mac]
 * @property {string} [q]         text in the domain
 * @property {string} [app]
 * @property {Action} [action]
 * @property {number} [from]      ms
 * @property {number} [to]        ms
 *
 * @typedef {{entries: LogEntry[], next: string|null}} LogPage
 *
 * @typedef {Object} Device
 * @property {string} mac
 * @property {string|null} userName
 * @property {string|null} userId
 * @property {'customer'|'monitor'|null} nameSource  customer = Network Control list, monitor = name typed in this section
 * @property {string} ip
 * @property {string} hostname
 * @property {boolean} online
 * @property {number|null} lastSeen
 * @property {number} bytesDown   today
 * @property {number} bytesUp     today
 * @property {boolean} randomMac
 * @property {boolean} billingBlocked  blocked by Network Control (unpaid or by hand)
 *
 * @typedef {{id: string, name: string, source: 'customer'|'monitor', macs: string[]}} User
 *
 * @typedef {'domain'|'app'|'category'|'internet'} RuleType   internet = no internet at all for that user or device
 * @typedef {{kind: 'all'|'user'|'device', id: string|null}} RuleScope
 * @typedef {{from: string, to: string}} Schedule  "HH:MM" Bangladesh time; may cross midnight
 *
 * @typedef {Object} RuleInput
 * @property {RuleType} type
 * @property {string} target      domain pattern, app id, category id, or '' for internet
 * @property {RuleScope} scope
 * @property {Schedule|null} schedule
 * @property {boolean} enabled
 *
 * @typedef {RuleInput & {id: string, createdAt: number, updatedAt: number}} Rule
 *
 * @typedef {'blocklist'|'strict'} ProtectionMode
 * @typedef {Object} ProtectionSettings
 * @property {boolean} [logging] router records visited site names (off unless set)
 * @property {boolean} enabled    master switch: off = nothing below is applied
 * @property {ProtectionMode} mode
 * @property {boolean} wireguard
 * @property {boolean} openvpn
 * @property {boolean} ipsec
 * @property {boolean} l2tp
 * @property {boolean} pptp
 * @property {boolean} vpnServices
 * @property {boolean} tor
 * @property {boolean} proxy
 * @property {boolean} doh
 * @property {boolean} dot
 * @property {boolean} quic
 * @property {boolean} dns
 * @property {boolean} ipv6
 *
 * @typedef {{id: string, kind: string, mac: string, userName: string|null, count: number, firstAt: number, lastAt: number}} VpnAttempt
 * @typedef {{id: string, at: number, actor: string, action: string, target: string, detail: string}} AuditEntry
 * @typedef {{name: string, count: number}} TopItem
 * @typedef {{hour: number, allowed: number, blocked: number}} HourCount
 * @typedef {{activeDevices: number, totalDevices: number, requestsToday: number, blockedToday: number, vpnAttemptsToday: number, topDomains: TopItem[], topApps: TopItem[], hours: HourCount[]}} Overview
 * @typedef {{provider: 'mock'|'http', retentionDays: number, agentLast: number|null, dayFull?: boolean}} MonitorStatus   dayFull = today's storage limit is reached, new entries are only counted
 */

/**
 * @typedef {Object} RouterMonitorProvider
 * @property {(filter: LogFilter, signal: AbortSignal) => AsyncIterable<LogEntry>} streamLogs
 * @property {(filter: LogFilter, page: {before?: string|null, limit?: number}) => Promise<LogPage>} getLogs  newest first
 * @property {() => Promise<Device[]>} getDevices
 * @property {() => Promise<Rule[]>} getRules
 * @property {(rule: RuleInput) => Promise<Rule>} addRule
 * @property {(id: string, patch: Partial<RuleInput>) => Promise<Rule>} updateRule
 * @property {(id: string) => Promise<void>} deleteRule
 * @property {() => Promise<ProtectionSettings>} getProtectionSettings
 * @property {(patch: Partial<ProtectionSettings>) => Promise<ProtectionSettings>} updateProtectionSettings
 * @property {() => Promise<VpnAttempt[]>} getVpnAttempts
 * @property {() => Promise<AuditEntry[]>} getAudit
 * @property {() => Promise<Overview>} getOverview
 * @property {() => Promise<MonitorStatus>} getStatus
 */

/**
 * @typedef {Object} UserDirectory
 * @property {(mac: string) => Promise<string|null>} resolveUser
 * @property {() => Promise<User[]>} listUsers
 * @property {(mac: string, name: string) => Promise<void>} setUserName  empty name = back to the Network Control name
 */

/** Switches shown in the protection card. `vpn: true` = hits are listed as VPN attempts. */
export const PROTECTION_SWITCHES = [
  { id: 'wireguard', group: 'VPN protocols', label: 'WireGuard', hint: 'UDP 51820 and the WireGuard handshake on any port', vpn: true },
  { id: 'openvpn', group: 'VPN protocols', label: 'OpenVPN', hint: 'Port 1194 and the OpenVPN handshake on any UDP port', vpn: true },
  { id: 'ipsec', group: 'VPN protocols', label: 'IPsec / IKEv2', hint: 'UDP 500 and 4500, ESP and AH. Also stops Wi‑Fi calling', vpn: true },
  { id: 'l2tp', group: 'VPN protocols', label: 'L2TP', hint: 'UDP 1701', vpn: true },
  { id: 'pptp', group: 'VPN protocols', label: 'PPTP', hint: 'TCP 1723 and GRE', vpn: true },
  { id: 'vpnServices', group: 'Services', label: 'Known VPN services', hint: 'Websites and app servers of popular VPN providers', vpn: true },
  { id: 'tor', group: 'Services', label: 'Tor', hint: 'Tor entry relays (daily list) and the usual Tor ports', vpn: true },
  { id: 'proxy', group: 'Services', label: 'Proxy / Shadowsocks', hint: 'Usual proxy ports: 1080, 3128, 8118, 8388', vpn: true },
  { id: 'doh', group: 'Encrypted DNS and QUIC', label: 'DNS over HTTPS (DoH)', hint: 'Known DoH servers' },
  { id: 'dot', group: 'Encrypted DNS and QUIC', label: 'DNS over TLS (DoT)', hint: 'Port 853. Android "Private DNS" stops working' },
  { id: 'dns', group: 'Encrypted DNS and QUIC', label: 'Outside DNS to router', hint: 'Port 53 is answered by the router. Queries are not logged' },
  { id: 'quic', group: 'Encrypted DNS and QUIC', label: 'QUIC (UDP 443)', hint: 'Browsers fall back to HTTPS, where the site name is visible' },
  { id: 'ipv6', group: 'Encrypted DNS and QUIC', label: 'IPv6', hint: 'Stops IPv6 internet. The monitor only reads IPv4' },
];
export const PROTECTION_KEYS = PROTECTION_SWITCHES.map((s) => s.id);
/** @type {ProtectionSettings} Everything is prepared, but the master switch starts off: nothing is blocked until the owner turns it on. */
export const DEFAULT_PROTECTION = { enabled: false, mode: 'blocklist', wireguard: true, openvpn: true, ipsec: true, l2tp: true, pptp: true, vpnServices: true, tor: true, proxy: true, doh: true, dot: true, dns: true, quic: true, ipv6: true };
/** From this many attempts a day a device gets an alert badge. */
export const VPN_ALERT_AT = 5;
