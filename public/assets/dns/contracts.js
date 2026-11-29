/**
 * PRIVATE VOLT — NEXTDNS CONTROL CENTER CONTRACTS
 * 
 * Strict Frontend-Only Architectural Data Contracts.
 * Zero mock data. Real initial empty states.
 * Ready for future secure server-side NextDNS API integration.
 */

/**
 * @typedef {'router_01' | 'router_02'} AccountSlot
 * @typedef {'not_connected' | 'connected' | 'error' | 'awaiting_backend'} ConnectionStatus
 * @typedef {'unavailable' | 'not_loaded' | 'ready' | 'empty'} DataStatus
 */

/**
 * @typedef {Object} NextDnsAccountState
 * @property {AccountSlot} slot
 * @property {string} name
 * @property {ConnectionStatus} connectionStatus
 * @property {string|null} profileId
 * @property {string|null} profileName
 * @property {string|null} lastSync
 * @property {string} description
 */

/**
 * @typedef {Object} NextDnsSecuritySettingItem
 * @property {string} id
 * @property {string} name
 * @property {string} category
 * @property {string} description
 * @property {boolean|null} enabled
 * @property {boolean} backendRequired
 * @property {string} statusLabel
 */

/**
 * Factory for creating clean, independent initial account states.
 * No mock data, no fake IPs, no fake profile IDs.
 * 
 * @param {AccountSlot} slot 
 * @param {string} name 
 * @param {ConnectionStatus} [initialStatus='not_connected']
 * @returns {NextDnsAccountState}
 */
export function createInitialAccountState(slot, name, initialStatus = 'not_connected') {
  return {
    slot,
    name,
    connectionStatus: initialStatus,
    profileId: null,
    profileName: null,
    lastSync: null,
    description: slot === 'router_01' ? 'Primary Physical Gateway (Router 01)' : 'Secondary Gateway / Mesh Node (Router 02)'
  };
}

/**
 * Canonical 11 Navigation Modules defined in master specification
 */
export const DNS_MODULES = [
  { id: 'overview', label: 'Overview', icon: 'overview', description: 'DNS metrics, status & telemetry' },
  { id: 'configurations', label: 'Configurations', icon: 'configurations', description: 'NextDNS profile & router assignments' },
  { id: 'security', label: 'Security', icon: 'security', description: 'Threat feeds, AI detection & DNSSEC' },
  { id: 'privacy', label: 'Privacy & Blocklists', icon: 'privacy', description: 'Tracker protection & curated blocklists' },
  { id: 'parental', label: 'Parental Controls', icon: 'parental', description: 'SafeSearch, restricted apps & content filtering' },
  { id: 'denylist', label: 'Denylist', icon: 'denylist', description: 'Explicit domain blocking rules' },
  { id: 'allowlist', label: 'Allowlist', icon: 'allowlist', description: 'Trusted domain exceptions' },
  { id: 'analytics', label: 'Analytics', icon: 'analytics', description: 'Traffic breakdown, query protocols & devices' },
  { id: 'logs', label: 'Live Logs', icon: 'logs', description: 'Real-time DNS query inspection stream' },
  { id: 'rewrites', label: 'DNS Rewrites', icon: 'rewrites', description: 'Custom A and AAAA record mappings' },
  { id: 'settings', label: 'Settings & Setup', icon: 'settings', description: 'Router setup, DoH, DoT, logging & performance' }
];

/**
 * Comprehensive NextDNS Security Settings catalog based on official specification.
 * Each control begins as 'Not loaded / Backend required' with toggle disabled.
 */
export const SECURITY_CONTROLS_CATALOG = [
  { id: 'threat_intel', name: 'Threat Intelligence Feeds', category: 'Protection', description: 'Block malware, ransomware, command & control servers, and phishing domains using real-time threat intelligence feeds.' },
  { id: 'ai_detection', name: 'AI-Driven Threat Detection', category: 'Protection', description: 'Detect and block zero-day malicious domains and newly activated threat vectors with machine learning heuristics.' },
  { id: 'google_safe_browsing', name: 'Google Safe Browsing', category: 'Reputation', description: 'Leverage Google Safe Browsing API to intercept deceptive websites and malicious downloads.' },
  { id: 'cryptojacking', name: 'Cryptojacking Protection', category: 'Web Shield', description: 'Prevent web-based cryptocurrency miners from running in browsers and stealing hardware compute resources.' },
  { id: 'dns_rebinding', name: 'DNS Rebinding Protection', category: 'Network', description: 'Prevent attackers from bypassing local IP firewalls using forged external-to-internal DNS resolutions.' },
  { id: 'idn_homographs', name: 'IDN Homograph Protection', category: 'Deception', description: 'Detect spoofed domains utilizing internationalized lookalike Unicode characters to mimic legitimate brands.' },
  { id: 'typosquatting', name: 'Typosquatting Protection', category: 'Deception', description: 'Block accidental visits to mistyped brand domains registered by threat actors.' },
  { id: 'dga_protection', name: 'Domain Generation Algorithm (DGA)', category: 'Advanced', description: 'Intercept dynamically generated domain queries typically leveraged by botnets and malware command infrastructure.' },
  { id: 'nrd_protection', name: 'Newly Registered Domains (NRD)', category: 'Reputation', description: 'Block domains registered in the last 30 days, which are disproportionately used for malicious campaigns.' },
  { id: 'ddns_protection', name: 'Dynamic DNS Hostname Protection', category: 'Network', description: 'Block known Dynamic DNS provider hostnames frequently exploited for temporary payload hosting.' },
  { id: 'parked_domains', name: 'Parked Domains Protection', category: 'Hygiene', description: 'Block monetized parked domains, ad-stuffed redirect portals, and domain squatter landing pages.' },
  { id: 'dnssec', name: 'DNSSEC Validation', category: 'Integrity', description: 'Enforce cryptographic DNS Security Extensions validation to prevent DNS cache poisoning and spoofing.' },
  { id: 'high_risk_tlds', name: 'High-Risk TLD Protection', category: 'Reputation', description: 'Block high-risk top-level domains known for lax registration standards and predominant abuse rates.' },
  { id: 'csam_protection', name: 'CSAM Blocking', category: 'Safety', description: 'Block domains hosting Child Sexual Abuse Material using verified law enforcement and NGO hash lists.' }
];

/**
 * Curated Privacy & Blocklist providers catalog (architectural references).
 */
export const PRIVACY_LISTS_CATALOG = [
  { id: 'nextdns_recommended', name: 'NextDNS Recommended', entries: '60,000+', description: 'Curated balance of ad and tracker blocking with minimal website breakage.' },
  { id: 'oisd', name: 'OISD (Full)', entries: '250,000+', description: 'Comprehensive domain blocklist focused on zero-breakage and high efficacy.' },
  { id: 'hagezi_multi_pro', name: 'HaGeZi - Multi PRO', entries: '180,000+', description: 'Aggressive tracking and ad protection blocklist curated for modern web environments.' },
  { id: 'adguard_dns', name: 'AdGuard DNS Filter', entries: '120,000+', description: 'Official AdGuard DNS filter targeting cross-platform ad networks and telemetry.' },
  { id: 'steven_black', name: 'Steven Black Unified', entries: '95,000+', description: 'Unified hosts file combining adware, malware, and rogue tracking nodes.' },
  { id: 'easylist', name: 'EasyList', entries: '75,000+', description: 'The primary filter list for adblocking, converted for DNS-level protection.' },
  { id: 'easyprivacy', name: 'EasyPrivacy', entries: '45,000+', description: 'Specialized privacy rule list that stops tracking beacons, scripts, and pixels.' }
];

/**
 * Parental Control Categories Catalog
 */
export const PARENTAL_CATEGORIES_CATALOG = [
  { id: 'adult', name: 'Adult Content & Pornography', icon: 'explicit', description: 'Explicit adult domains, erotic media, and age-restricted portals.' },
  { id: 'gambling', name: 'Gambling & Betting', icon: 'dice', description: 'Online casinos, sports betting, lottery, and wager platforms.' },
  { id: 'dating', name: 'Dating & Hookup Services', icon: 'heart', description: 'Dating apps, personals services, and matchmaking websites.' },
  { id: 'social_networks', name: 'Social Networks', icon: 'share', description: 'General social media networks, feeds, and microblogging platforms.' },
  { id: 'gaming', name: 'Gaming Platforms', icon: 'gamepad', description: 'Online gaming portals, game downloads, and distribution networks.' },
  { id: 'piracy', name: 'Piracy & Torrents', icon: 'download', description: 'Torrent trackers, illegal streaming sites, and warez distribution.' },
  { id: 'drugs', name: 'Drugs & Substances', icon: 'pill', description: 'Illicit drug marketplaces, drug paraphernalia, and related content.' },
  { id: 'weapons', name: 'Weapons & Violence', icon: 'shield', description: 'Firearms sales, explosive fabrication guides, and graphic violence.' }
];

/**
 * Popular Apps Catalog for NextDNS Parental Control
 */
export const APPS_CATALOG = [
  { id: 'youtube', name: 'YouTube', category: 'Streaming Video' },
  { id: 'tiktok', name: 'TikTok', category: 'Social Media' },
  { id: 'facebook', name: 'Facebook & Messenger', category: 'Social Media' },
  { id: 'instagram', name: 'Instagram', category: 'Social Media' },
  { id: 'snapchat', name: 'Snapchat', category: 'Social Media' },
  { id: 'twitter', name: 'X (Twitter)', category: 'Social Media' },
  { id: 'discord', name: 'Discord', category: 'Chat & Community' },
  { id: 'twitch', name: 'Twitch', category: 'Live Streaming' },
  { id: 'roblox', name: 'Roblox', category: 'Gaming' },
  { id: 'fortnite', name: 'Fortnite & Epic Games', category: 'Gaming' },
  { id: 'steam', name: 'Steam', category: 'Gaming' },
  { id: 'reddit', name: 'Reddit', category: 'Forum & News' }
];
