// App catalog: which domains belong to which app. The router sees only the site name (TLS SNI / HTTP Host), so an app is recognised by its domains.
// On a router with nDPI the app name can also come from the router; then `ndpi` maps nDPI's name to the id here.
// `cidrs` is for apps that connect to fixed addresses without a site name. Telegram: https://core.telegram.org/resources/cidr.txt
export const CATEGORIES = [
  { id: 'social', name: 'Social' },
  { id: 'video', name: 'Video Streaming' },
  { id: 'gaming', name: 'Gaming' },
  { id: 'messaging', name: 'Messaging' },
  { id: 'music', name: 'Music' },
  { id: 'vpn', name: 'VPN & Proxy' },
];
const A = (id, name, category, domains, extra = {}) => ({ id, name, category, domains, ...extra });
export const APPS = [
  A('facebook', 'Facebook', 'social', ['facebook.com', 'fb.com', 'fb.watch', 'fbcdn.net', 'fbsbx.com']),
  A('instagram', 'Instagram', 'social', ['instagram.com', 'cdninstagram.com', 'ig.me']),
  A('tiktok', 'TikTok', 'social', ['tiktok.com', 'tiktokv.com', 'tiktokcdn.com', 'ttwstatic.com', 'byteoversea.com', 'ibytedtos.com', 'ibyteimg.com', 'musical.ly']),
  A('snapchat', 'Snapchat', 'social', ['snapchat.com', 'sc-cdn.net', 'sc-static.net', 'snapkit.com', 'bitmoji.com']),
  A('x', 'X (Twitter)', 'social', ['x.com', 'twitter.com', 'twimg.com', 't.co'], { ndpi: ['twitter'] }),
  A('threads', 'Threads', 'social', ['threads.net', 'threads.com']),
  A('reddit', 'Reddit', 'social', ['reddit.com', 'redd.it', 'redditstatic.com', 'redditmedia.com']),
  A('pinterest', 'Pinterest', 'social', ['pinterest.com', 'pinimg.com']),
  A('linkedin', 'LinkedIn', 'social', ['linkedin.com', 'licdn.com']),
  A('youtube', 'YouTube', 'video', ['youtube.com', 'youtu.be', 'googlevideo.com', 'ytimg.com', 'youtube-nocookie.com', 'youtubei.googleapis.com']),
  A('netflix', 'Netflix', 'video', ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com', 'nflxso.net']),
  A('primevideo', 'Prime Video', 'video', ['primevideo.com', 'aiv-cdn.net', 'aiv-delivery.net', 'pv-cdn.net'], { ndpi: ['amazonvideo'] }),
  A('disney', 'Disney+', 'video', ['disneyplus.com', 'disney-plus.net', 'dssott.com', 'bamgrid.com'], { ndpi: ['disneyplus'] }),
  A('twitch', 'Twitch', 'video', ['twitch.tv', 'ttvnw.net', 'jtvnw.net']),
  A('dailymotion', 'Dailymotion', 'video', ['dailymotion.com', 'dmcdn.net']),
  A('hoichoi', 'Hoichoi', 'video', ['hoichoi.tv']),
  A('chorki', 'Chorki', 'video', ['chorki.com']),
  A('toffee', 'Toffee', 'video', ['toffeelive.com']),
  A('freefire', 'Free Fire (Garena)', 'gaming', ['garena.com', 'garenanow.com', 'freefiremobile.com', 'freefiremobile-a.akamaihd.net']),
  A('pubg', 'PUBG Mobile', 'gaming', ['pubgmobile.com', 'pubg.com', 'igamecj.com', 'proximabeta.com']),
  A('mlbb', 'Mobile Legends', 'gaming', ['mobilelegends.com', 'moonton.com', 'youngjoygame.com']),
  A('cod', 'Call of Duty', 'gaming', ['callofduty.com', 'activision.com']),
  A('supercell', 'Clash of Clans / Supercell', 'gaming', ['supercell.com', 'clashofclans.com', 'clashroyaleapp.com', 'brawlstarsgame.com']),
  A('roblox', 'Roblox', 'gaming', ['roblox.com', 'rbxcdn.com']),
  A('minecraft', 'Minecraft', 'gaming', ['minecraft.net', 'mojang.com', 'minecraftservices.com']),
  A('epic', 'Fortnite / Epic Games', 'gaming', ['epicgames.com', 'epicgames.dev', 'fortnite.com'], { ndpi: ['epicgames'] }),
  A('riot', 'Valorant / Riot Games', 'gaming', ['riotgames.com', 'playvalorant.com', 'leagueoflegends.com', 'pvp.net', 'riotcdn.net'], { ndpi: ['riotgames'] }),
  A('steam', 'Steam', 'gaming', ['steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'steamcontent.com', 'steamserver.net']),
  A('playstation', 'PlayStation', 'gaming', ['playstation.com', 'playstation.net']),
  A('xbox', 'Xbox', 'gaming', ['xbox.com', 'xboxlive.com']),
  A('whatsapp', 'WhatsApp', 'messaging', ['whatsapp.com', 'whatsapp.net', 'wa.me']),
  A('messenger', 'Messenger', 'messaging', ['messenger.com', 'm.me', 'edge-chat.facebook.com', 'edge-mqtt.facebook.com'], { ndpi: ['facebookmessenger'] }),
  A('telegram', 'Telegram', 'messaging', ['telegram.org', 't.me', 'telegram.me', 'telegra.ph', 'telesco.pe', 'cdn-telegram.org'], { cidrs: ['91.108.4.0/22', '91.108.8.0/22', '91.108.12.0/22', '91.108.16.0/22', '91.108.20.0/22', '91.108.56.0/22', '91.105.192.0/23', '149.154.160.0/20', '185.76.151.0/24'] }),
  A('imo', 'imo', 'messaging', ['imo.im']),
  A('viber', 'Viber', 'messaging', ['viber.com']),
  A('signal', 'Signal', 'messaging', ['signal.org', 'whispersystems.org']),
  A('discord', 'Discord', 'messaging', ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'discord.media']),
  A('spotify', 'Spotify', 'music', ['spotify.com', 'scdn.co', 'spotifycdn.com']),
  A('soundcloud', 'SoundCloud', 'music', ['soundcloud.com', 'sndcdn.com']),
  // Blocked with the "Known VPN services" switch, not with app rules.
  A('nordvpn', 'NordVPN', 'vpn', ['nordvpn.com', 'nordcdn.com']),
  A('expressvpn', 'ExpressVPN', 'vpn', ['expressvpn.com']),
  A('protonvpn', 'Proton VPN', 'vpn', ['protonvpn.com', 'protonvpn.ch']),
  A('surfshark', 'Surfshark', 'vpn', ['surfshark.com']),
  A('warp', 'Cloudflare WARP', 'vpn', ['cloudflareclient.com']),
  A('windscribe', 'Windscribe', 'vpn', ['windscribe.com']),
  A('tunnelbear', 'TunnelBear', 'vpn', ['tunnelbear.com']),
  A('hotspotshield', 'Hotspot Shield', 'vpn', ['hotspotshield.com', 'hsselite.com']),
  A('cyberghost', 'CyberGhost', 'vpn', ['cyberghostvpn.com']),
  A('pia', 'Private Internet Access', 'vpn', ['privateinternetaccess.com']),
  A('psiphon', 'Psiphon', 'vpn', ['psiphon.ca', 'psiphon3.com']),
  A('lantern', 'Lantern', 'vpn', ['getlantern.org']),
  A('hola', 'Hola', 'vpn', ['hola.org']),
  A('operavpn', 'Opera VPN', 'vpn', ['sec-tunnel.com']),
  A('vpngate', 'VPN Gate', 'vpn', ['vpngate.net']),
  A('torproject', 'Tor Project', 'vpn', ['torproject.org']),
];
// Names of well-known DoH servers. Their addresses come from the daily list on the router (router/rmon-lists).
export const DOH_DOMAINS = ['dns.google', 'cloudflare-dns.com', 'one.one.one.one', 'dns.quad9.net', 'doh.opendns.com', 'dns.adguard.com', 'dns.adguard-dns.com', 'doh.cleanbrowsing.org', 'doh.mullvad.net', 'dns.controld.com'];

const BY_ID = new Map(APPS.map((a) => [a.id, a]));
const BY_DOMAIN = new Map(APPS.flatMap((a) => a.domains.map((d) => [d, a])));
const BY_NDPI = new Map(APPS.flatMap((a) => [a.id, ...(a.ndpi ?? [])].map((n) => [n, a])));
export const appById = (id) => BY_ID.get(id) ?? null;
export const categoryName = (id) => CATEGORIES.find((c) => c.id === id)?.name ?? null;
/** The app of a host name: the longest listed suffix wins, so edge-chat.facebook.com is Messenger, not Facebook. */
export function appOf(host) {
  let h = String(host ?? '').toLowerCase();
  while (h) { const a = BY_DOMAIN.get(h); if (a) return a; const i = h.indexOf('.'); if (i < 0) return null; h = h.slice(i + 1); }
  return null;
}
/** nDPI / netifyd application name ("netify.youtube", "TikTok") -> catalog entry. */
export const appFromNdpi = (name) => BY_NDPI.get(String(name ?? '').toLowerCase().replace(/^.*\./, '').replace(/[^a-z0-9]/g, '')) ?? null;
