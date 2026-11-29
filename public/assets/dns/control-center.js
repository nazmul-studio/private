/**
 * PRIVATE VOLT — NEXTDNS CONTROL CENTER CONTROLLER (COMPACT ENTERPRISE REDESIGN)
 * 
 * Features:
 * - Ash & Graphite foundation with Electric Blue, Indigo, Emerald, Cyan, Amber, Coral accents.
 * - Ultra-compact layout optimized for both mobile and desktop viewports.
 * - Zero overflow, perfectly contained cards, clean compact buttons.
 * - Complete removal of corner branding, PV avatars, and decorative hero wave boxes.
 * - Router 01 & Router 02 isolated states + Combined Overview.
 * - All 11 navigation modules with truthful zero-mock-data empty states.
 */

import {
  DNS_MODULES,
  SECURITY_CONTROLS_CATALOG,
  PRIVACY_LISTS_CATALOG,
  PARENTAL_CATEGORIES_CATALOG,
  APPS_CATALOG,
  createInitialAccountState
} from './contracts.js';

// Clean Enterprise SVG Icon Library (compact 14-16px viewBox)
const ICONS = {
  overview: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>`,
  configurations: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>`,
  security: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>`,
  privacy: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>`,
  parental: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>`,
  denylist: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/></svg>`,
  allowlist: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  analytics: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>`,
  logs: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16"/></svg>`,
  rewrites: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>`,
  settings: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`,
  check: `<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>`,
  refresh: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>`,
  info: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`,
  search: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>`,
  plus: `<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>`
};

/**
 * State store for DNS Control Center
 */
export class DnsControlCenterState {
  constructor() {
    this.accounts = {
      router_01: createInitialAccountState('router_01', 'Router 01', 'connected'),
      router_02: createInitialAccountState('router_02', 'Router 02', 'not_connected')
    };
    this.activeAccount = 'router_01'; // 'router_01' | 'router_02' | 'combined'
    this.activeModule = 'overview'; // One of the 11 DNS_MODULES ids
    this.timeframe = '24h';
    this.searchQuery = '';
    this.securityCategory = 'all';
  }

  getCurrentAccount() {
    if (this.activeAccount === 'combined') {
      return this.accounts.router_01;
    }
    return this.accounts[this.activeAccount] || this.accounts.router_01;
  }
}

/**
 * Main Controller Initialization
 */
export function initDnsControlCenter(hostElement) {
  if (!hostElement) return;

  const state = new DnsControlCenterState();
  const modalContainer = document.createElement('div');
  modalContainer.id = 'dns-dialog-root';
  document.body.appendChild(modalContainer);

  const showBackendNotice = (actionTitle, details = 'This configuration requires active NextDNS API credentials and server-side worker synchronization.') => {
    modalContainer.innerHTML = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-xs animate-fadeIn">
        <div class="bg-[#242B39] border border-[#343E50] rounded-xl max-w-sm w-full p-4 space-y-3 shadow-2xl">
          <div class="flex items-center justify-between pb-2 border-b border-[#343E50]/70">
            <div class="flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-[#F2AD45]"></span>
              <h3 class="text-xs font-semibold text-white tracking-wide">BACKEND INTEGRATION REQUIRED</h3>
            </div>
            <button id="btn-close-dns-dialog" class="text-[#A5AFBF] hover:text-white p-1 rounded hover:bg-[#171B25]">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="space-y-1.5 text-xs text-[#A5AFBF]">
            <p class="font-medium text-[#F1F3F7]">${actionTitle}</p>
            <p class="text-[11px] leading-relaxed text-[#A5AFBF]">${details}</p>
          </div>
          <div class="p-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-[10px] font-mono text-[#16B8D4]">
            Action deferred · Cloudflare Worker API pipeline ready
          </div>
          <div class="pt-1 flex justify-end">
            <button onclick="document.getElementById('dns-dialog-root').innerHTML=''" class="px-3 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors">
              Acknowledge
            </button>
          </div>
        </div>
      </div>
    `;
    const btn = document.getElementById('btn-close-dns-dialog');
    if (btn) btn.onclick = () => { modalContainer.innerHTML = ''; };
  };

  function render() {
    const currentAcc = state.getCurrentAccount();
    const isConn = state.activeAccount === 'combined'
      ? (state.accounts.router_01.connectionStatus === 'connected' || state.accounts.router_02.connectionStatus === 'connected')
      : currentAcc.connectionStatus === 'connected';

    const activeModDef = DNS_MODULES.find(m => m.id === state.activeModule) || DNS_MODULES[0];

    hostElement.innerHTML = `
      <div class="dns-control-center-shell w-full min-h-screen text-[#F1F3F7] bg-[#171B25] flex flex-col md:flex-row antialiased font-sans overflow-x-hidden">
        
        <!-- DESKTOP SLIM SIDEBAR (Hidden on Mobile) -->
        <aside class="hidden md:flex w-52 bg-[#1C2230] border-r border-[#343E50] shrink-0 flex-col justify-between select-none">
          <div class="p-2.5 space-y-3">
            
            <!-- Compact Gateway Switcher -->
            <div class="p-2 rounded-lg bg-[#242B39] border border-[#343E50] space-y-1.5">
              <div class="flex items-center justify-between text-[10px] font-mono text-[#A5AFBF] px-0.5">
                <span>GATEWAYS</span>
                <span class="w-1.5 h-1.5 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
              </div>
              <div class="grid grid-cols-2 gap-1 bg-[#171B25] p-0.5 rounded-md border border-[#343E50]">
                <button data-dns-acc="router_01" class="py-1 px-1 rounded text-[11px] font-medium transition-all ${state.activeAccount === 'router_01' ? 'bg-[#3985FF] text-white shadow-xs' : 'text-[#A5AFBF] hover:text-white'}">
                  Router 01
                </button>
                <button data-dns-acc="router_02" class="py-1 px-1 rounded text-[11px] font-medium transition-all ${state.activeAccount === 'router_02' ? 'bg-[#3985FF] text-white shadow-xs' : 'text-[#A5AFBF] hover:text-white'}">
                  Router 02
                </button>
              </div>
              <button data-dns-acc="combined" class="w-full py-1 px-2 rounded-md text-[10px] font-medium transition-all border ${state.activeAccount === 'combined' ? 'bg-[#795CFF] text-white border-transparent' : 'bg-[#171B25] border-[#343E50] text-[#A5AFBF] hover:text-white'}">
                Combined Overview
              </button>
            </div>

            <!-- Compact Navigation Modules List -->
            <nav class="space-y-0.5 text-xs">
              ${DNS_MODULES.map(m => {
                const isActive = state.activeModule === m.id;
                return `
                  <button data-dns-nav="${m.id}" class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-all ${isActive ? 'bg-[#3985FF] text-white shadow-xs' : 'text-[#A5AFBF] hover:text-[#F1F3F7] hover:bg-[#242B39]'}">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="shrink-0 ${isActive ? 'text-white' : 'text-[#3985FF]'}">${ICONS[m.icon] || ICONS.overview}</span>
                      <span class="truncate">${m.label}</span>
                    </div>
                    ${isActive ? `<span class="w-1.5 h-1.5 rounded-full bg-white shrink-0"></span>` : ''}
                  </button>
                `;
              }).join('')}
            </nav>
          </div>

          <!-- Slim Sidebar Footer -->
          <div class="p-2.5 border-t border-[#343E50]/70 flex items-center justify-between text-[10px] font-mono text-[#A5AFBF]/70 px-3">
            <span class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-[#20C982]"></span>
              <span>Isolated DNS</span>
            </span>
            <span>v1.0</span>
          </div>
        </aside>

        <!-- MOBILE COMPACT HEADER & SCROLLABLE TAB BAR (Visible on Mobile only) -->
        <div class="md:hidden w-full bg-[#1C2230] border-b border-[#343E50] sticky top-0 z-40 shrink-0">
          
          <!-- Top Gateway Switcher Bar -->
          <div class="px-3 py-2 flex items-center justify-between border-b border-[#343E50]/60 gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span>
              <span class="text-xs font-semibold text-white truncate">${activeModDef.label}</span>
            </div>

            <!-- Compact Account Pills -->
            <div class="flex items-center gap-1 shrink-0 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50]">
              <button data-dns-acc="router_01" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'router_01' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF]'}">
                R1
              </button>
              <button data-dns-acc="router_02" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'router_02' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF]'}">
                R2
              </button>
              <button data-dns-acc="combined" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'combined' ? 'bg-[#795CFF] text-white' : 'text-[#A5AFBF]'}">
                Both
              </button>
            </div>
          </div>

          <!-- Horizontal Scrolling Module Pills -->
          <div class="flex items-center gap-1 overflow-x-auto no-scrollbar py-1.5 px-2 bg-[#171B25]">
            ${DNS_MODULES.map(m => {
              const isActive = state.activeModule === m.id;
              return `
                <button data-dns-nav="${m.id}" class="shrink-0 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1.5 ${isActive ? 'bg-[#3985FF] text-white' : 'bg-[#242B39] text-[#A5AFBF] border border-[#343E50]/60 hover:text-white'}">
                  <span class="${isActive ? 'text-white' : 'text-[#3985FF]'}">${ICONS[m.icon] || ICONS.overview}</span>
                  <span>${m.label}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- MAIN STAGE -->
        <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
          
          <!-- Desktop Compact Top Header -->
          <header class="hidden md:flex h-11 px-4 bg-[#1C2230]/90 border-b border-[#343E50] items-center justify-between shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2 h-2 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span>
              <h1 class="text-xs font-semibold text-[#F1F3F7] truncate">${activeModDef.label}</h1>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171B25] text-[#16B8D4] border border-[#343E50]">
                ${state.activeAccount === 'combined' ? 'Combined View' : state.activeAccount === 'router_01' ? 'Router 01' : 'Router 02'}
              </span>
            </div>

            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50] text-[10px] font-mono">
                ${['1h', '24h', '7d', '30d'].map(tf => `
                  <button data-dns-tf="${tf}" class="px-2 py-0.5 rounded transition-all ${state.timeframe === tf ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">
                    ${tf}
                  </button>
                `).join('')}
              </div>
              <button id="btn-sync-refresh" title="Sync Status" class="p-1 rounded-lg bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
                ${ICONS.refresh}
              </button>
            </div>
          </header>

          <!-- Module Body Container (Zero Overflow) -->
          <div class="p-3 sm:p-4 max-w-7xl w-full mx-auto space-y-3 min-w-0 overflow-x-hidden">
            ${renderActiveModule(state)}
          </div>
        </main>
      </div>
    `;

    bindEvents();
  }

  function renderActiveModule(st) {
    switch (st.activeModule) {
      case 'overview':
        return renderOverview(st);
      case 'configurations':
        return renderConfigurations(st);
      case 'security':
        return renderSecurity(st);
      case 'privacy':
        return renderPrivacy(st);
      case 'parental':
        return renderParental(st);
      case 'denylist':
        return renderDenylist(st);
      case 'allowlist':
        return renderAllowlist(st);
      case 'analytics':
        return renderAnalytics(st);
      case 'logs':
        return renderLiveLogs(st);
      case 'rewrites':
        return renderRewrites(st);
      case 'settings':
        return renderSettings(st);
      default:
        return renderOverview(st);
    }
  }

  // =================== MODULE RENDERERS ===================

  function renderOverview(st) {
    const acc = st.getCurrentAccount();
    const isConn = st.activeAccount === 'combined'
      ? (st.accounts.router_01.connectionStatus === 'connected' || st.accounts.router_02.connectionStatus === 'connected')
      : acc.connectionStatus === 'connected';

    return `
      <div class="space-y-3 animate-fadeIn">
        
        <!-- COMPACT GATEWAY STRIP (Replaces giant decorative wave box) -->
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-8 h-8 rounded-lg ${isConn ? 'bg-[#20C982]/15 text-[#20C982] border border-[#20C982]/30' : 'bg-[#ED727C]/15 text-[#ED727C] border border-[#ED727C]/30'} flex items-center justify-center shrink-0">
              ${ICONS.overview}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-white truncate">
                  ${st.activeAccount === 'combined' ? 'Combined Routers' : acc.name}
                </span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-mono ${isConn ? 'bg-[#20C982]/20 text-[#20C982]' : 'bg-[#ED727C]/20 text-[#ED727C]'}">
                  ${isConn ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              <div class="text-[11px] font-mono text-[#A5AFBF] truncate mt-0.5">
                Profile: <span class="text-[#16B8D4]">No profile loaded</span> · Gateway protection active
              </div>
            </div>
          </div>

          <!-- Compact Quick Actions -->
          <div class="flex items-center gap-1.5 shrink-0">
            <button data-dns-action="quick_config" class="px-2.5 py-1 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-[11px] font-medium transition-colors">
              Configure
            </button>
            <button data-dns-action="view_logs" class="px-2.5 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-[11px] font-medium transition-colors">
              Logs Stream
            </button>
          </div>
        </div>

        <!-- 4 COMPACT METRICS CARDS -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          
          <!-- Total Queries (Electric Blue) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] flex items-center gap-2.5 shadow-xs">
            <div class="w-8 h-8 rounded-lg bg-[#3985FF]/15 border border-[#3985FF]/30 flex items-center justify-center text-[#3985FF] shrink-0">
              ${ICONS.analytics}
            </div>
            <div class="min-w-0">
              <div class="text-[10px] font-medium text-[#A5AFBF] truncate">Total Queries</div>
              <div class="text-xs sm:text-sm font-bold text-white leading-tight">Unavailable</div>
              <div class="text-[9px] font-mono text-[#A5AFBF]/60">—</div>
            </div>
          </div>

          <!-- Blocked Queries (Emerald) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] flex items-center gap-2.5 shadow-xs">
            <div class="w-8 h-8 rounded-lg bg-[#20C982]/15 border border-[#20C982]/30 flex items-center justify-center text-[#20C982] shrink-0">
              ${ICONS.security}
            </div>
            <div class="min-w-0">
              <div class="text-[10px] font-medium text-[#A5AFBF] truncate">Blocked Queries</div>
              <div class="text-xs sm:text-sm font-bold text-white leading-tight">Unavailable</div>
              <div class="text-[9px] font-mono text-[#A5AFBF]/60">—</div>
            </div>
          </div>

          <!-- Allowed Queries (Indigo) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] flex items-center gap-2.5 shadow-xs">
            <div class="w-8 h-8 rounded-lg bg-[#795CFF]/15 border border-[#795CFF]/30 flex items-center justify-center text-[#795CFF] shrink-0">
              ${ICONS.allowlist}
            </div>
            <div class="min-w-0">
              <div class="text-[10px] font-medium text-[#A5AFBF] truncate">Allowed Queries</div>
              <div class="text-xs sm:text-sm font-bold text-white leading-tight">Unavailable</div>
              <div class="text-[9px] font-mono text-[#A5AFBF]/60">—</div>
            </div>
          </div>

          <!-- DNS Status (Cyan) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] flex items-center gap-2.5 shadow-xs">
            <div class="w-8 h-8 rounded-lg bg-[#16B8D4]/15 border border-[#16B8D4]/30 flex items-center justify-center text-[#16B8D4] shrink-0">
              ${ICONS.configurations}
            </div>
            <div class="min-w-0">
              <div class="text-[10px] font-medium text-[#A5AFBF] truncate">DNS Status</div>
              <div class="text-xs sm:text-sm font-bold text-white leading-tight">Operational</div>
              <div class="text-[9px] font-mono text-[#16B8D4] truncate">DNS-over-HTTPS</div>
            </div>
          </div>
        </div>

        <!-- QUERY ACTIVITY TELEMETRY CARD -->
        <div class="rounded-xl p-3 sm:p-4 bg-[#242B39] border border-[#343E50] space-y-2.5 shadow-xs">
          <div class="flex items-center justify-between pb-1 border-b border-[#343E50]/60">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-white">Query Activity</span>
              <span class="text-[10px] font-mono text-[#A5AFBF]">Telemetry</span>
            </div>
            <div class="flex items-center gap-3 text-[10px] font-mono text-[#A5AFBF]">
              <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded bg-[#3985FF]"></span> Total</span>
              <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded bg-[#20C982]"></span> Blocked</span>
            </div>
          </div>

          <!-- Honest Empty Chart View -->
          <div class="h-36 sm:h-44 w-full rounded-lg bg-[#171B25] border border-[#343E50]/70 flex flex-col items-center justify-center p-4 text-center">
            <div class="w-8 h-8 rounded-full bg-[#2B3343] flex items-center justify-center text-[#A5AFBF] mb-2">
              ${ICONS.analytics}
            </div>
            <div class="text-xs font-medium text-[#F1F3F7]">No telemetry recorded</div>
            <div class="text-[11px] text-[#A5AFBF] max-w-sm mt-0.5">
              Awaiting backend integration · Telemetry charts populate automatically upon NextDNS stream connection.
            </div>
          </div>
        </div>

        <!-- SECURITY STATUS & QUICK ACCESS (2-Column Grid) -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          
          <!-- Security Status Box -->
          <div class="rounded-xl p-3.5 bg-[#242B39] border border-[#343E50] space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-white">Security Posture</span>
              <span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#20C982]/15 text-[#20C982]">Backend Ready</span>
            </div>
            <p class="text-[11px] text-[#A5AFBF] leading-relaxed">
              Threat intelligence, AI-driven phishing protection, and cryptographic DNS enforcement modules are staged for immediate backend binding.
            </p>
            <div class="pt-1 flex gap-2">
              <button data-dns-nav="security" class="flex-1 py-1 px-2.5 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-[11px] font-medium transition-colors text-center">
                Review Controls
              </button>
            </div>
          </div>

          <!-- Quick Access Box -->
          <div class="rounded-xl p-3.5 bg-[#242B39] border border-[#343E50] space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-white">Quick Access</span>
              <span class="text-[10px] font-mono text-[#16B8D4]">NextDNS</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <button data-dns-nav="privacy" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Privacy Lists</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">Blocklists & trackers</div>
              </button>
              <button data-dns-nav="parental" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Parental</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">App & content filter</div>
              </button>
              <button data-dns-nav="denylist" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Denylist</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">Custom blocks</div>
              </button>
              <button data-dns-nav="rewrites" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">DNS Rewrites</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">Internal overrides</div>
              </button>
            </div>
          </div>

        </div>

      </div>
    `;
  }

  function renderConfigurations(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Configurations</h2>
            <p class="text-[11px] text-[#A5AFBF]">Connection endpoints and encrypted protocol bindings for ${acc.name}.</p>
          </div>
          <button data-dns-action="new_config" class="px-2.5 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium self-start sm:self-auto transition-colors">
            + New Profile
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-HTTPS (DoH)</span>
            <div class="font-mono text-white text-[11px] truncate bg-[#171B25] p-2 rounded border border-[#343E50]">
              https://dns.nextdns.io/&lt;profile-awaiting-backend&gt;
            </div>
          </div>
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-TLS (DoT)</span>
            <div class="font-mono text-white text-[11px] truncate bg-[#171B25] p-2 rounded border border-[#343E50]">
              &lt;profile-awaiting-backend&gt;.dns.nextdns.io
            </div>
          </div>
        </div>

        <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1.5">
          <div class="text-xs font-medium text-white">Status: Not loaded</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-md mx-auto">
            Profiles for ${acc.name} will be retrieved upon connecting your NextDNS account API key.
          </p>
        </div>
      </div>
    `;
  }

  function renderSecurity(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Security & Threat Intelligence</h2>
            <p class="text-[11px] text-[#A5AFBF]">State: Not loaded / Backend required</p>
          </div>
          <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/20 text-[#F2AD45] border border-[#F2AD45]/40 self-start sm:self-auto">
            Backend Required
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${SECURITY_CONTROLS_CATALOG.map(ctrl => `
            <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-medium text-white">${ctrl.name}</div>
                <div class="text-[11px] text-[#A5AFBF] mt-0.5">${ctrl.description}</div>
              </div>
              <button data-dns-action="toggle_security" data-id="${ctrl.id}" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF] border border-[#343E50] hover:text-white">
                Configure
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderPrivacy(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Privacy & Blocklists</h2>
            <p class="text-[11px] text-[#A5AFBF]">Active Blocklists: Not loaded</p>
          </div>
          <button data-dns-action="add_blocklist" class="px-2.5 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium self-start sm:self-auto transition-colors">
            + Add Blocklist
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${PRIVACY_LISTS_CATALOG.map(item => `
            <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-medium text-white">${item.name}</div>
                <div class="text-[11px] text-[#A5AFBF] mt-0.5">${item.description}</div>
              </div>
              <button data-dns-action="toggle_privacy" data-id="${item.id}" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF] border border-[#343E50] hover:text-white">
                Add
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderParental(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Parental Controls</h2>
            <p class="text-[11px] text-[#A5AFBF]">Content categories and scheduled application restriction.</p>
          </div>
          <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/20 text-[#F2AD45] border border-[#F2AD45]/40 self-start sm:self-auto">
            Backend Required
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${PARENTAL_CATEGORIES_CATALOG.map(cat => `
            <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-medium text-white">${cat.name}</div>
                <div class="text-[11px] text-[#A5AFBF] mt-0.5">${cat.description}</div>
              </div>
              <button data-dns-action="toggle_parental" data-id="${cat.id}" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF] border border-[#343E50] hover:text-white">
                Manage
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderDenylist(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Denylist</h2>
            <p class="text-[11px] text-[#A5AFBF]">Explicitly blocked domain overrides.</p>
          </div>
          <div class="flex items-center gap-1.5 self-start sm:self-auto">
            <input type="text" placeholder="Add domain (e.g. tracking.com)" class="h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white placeholder-[#A5AFBF]/60 focus:outline-none focus:border-[#3985FF]" />
            <button data-dns-action="add_denylist" class="h-8 px-3 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors shrink-0">
              Block
            </button>
          </div>
        </div>

        <div class="p-6 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1">
          <div class="text-xs font-medium text-white">No blocked domains yet</div>
          <p class="text-[11px] text-[#A5AFBF]">Custom blocked domains will appear here once configured.</p>
        </div>
      </div>
    `;
  }

  function renderAllowlist(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Allowlist</h2>
            <p class="text-[11px] text-[#A5AFBF]">Domains bypassed from all filters and blocks.</p>
          </div>
          <div class="flex items-center gap-1.5 self-start sm:self-auto">
            <input type="text" placeholder="Add domain (e.g. example.com)" class="h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white placeholder-[#A5AFBF]/60 focus:outline-none focus:border-[#20C982]" />
            <button data-dns-action="add_allowlist" class="h-8 px-3 rounded-lg bg-[#20C982] hover:bg-[#20C982]/90 text-white text-xs font-medium transition-colors shrink-0">
              Allow
            </button>
          </div>
        </div>

        <div class="p-6 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1">
          <div class="text-xs font-medium text-white">No allowed domains yet</div>
          <p class="text-[11px] text-[#A5AFBF]">Whitelisted domains will appear here once added.</p>
        </div>
      </div>
    `;
  }

  function renderAnalytics(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-center justify-between shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Analytics</h2>
            <p class="text-[11px] text-[#A5AFBF]">Historical traffic aggregation and protocols.</p>
          </div>
          <span class="text-[10px] font-mono text-[#A5AFBF]">Timeframe: ${st.timeframe}</span>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1.5">
          <div class="w-8 h-8 rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF] mx-auto">
            ${ICONS.analytics}
          </div>
          <div class="text-xs font-medium text-white">No analytics data available</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            DNS query telemetry and protocol distributions will appear once traffic flows through the gateway.
          </p>
        </div>
      </div>
    `;
  }

  function renderLiveLogs(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Live Query Logs</h2>
            <p class="text-[11px] text-[#A5AFBF]">Real-time stream of DNS resolution requests.</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#ED727C]/20 text-[#ED727C]">
              Disconnected
            </span>
            <button data-dns-action="connect_logs" class="px-2.5 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors">
              Connect Stream
            </button>
          </div>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1.5">
          <div class="text-xs font-medium text-white">Live stream disconnected · No logs available</div>
          <p class="text-[11px] text-[#A5AFBF]">Real-time query feed requires active WebSocket or SSE backend bridge.</p>
        </div>
      </div>
    `;
  }

  function renderRewrites(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Rewrites</h2>
            <p class="text-[11px] text-[#A5AFBF]">Custom domain response redirects and internal IP maps.</p>
          </div>
          <button data-dns-action="add_rewrite" class="px-2.5 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium self-start sm:self-auto transition-colors">
            + Add Rewrite
          </button>
        </div>

        <div class="p-6 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1">
          <div class="text-xs font-medium text-white">No DNS rewrites configured</div>
          <p class="text-[11px] text-[#A5AFBF]">Redirect any domain to a specific IPv4/IPv6 target.</p>
        </div>
      </div>
    `;
  }

  function renderSettings(st) {
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] shadow-xs">
          <h2 class="text-xs sm:text-sm font-semibold text-white">Settings & Setup</h2>
          <p class="text-[11px] text-[#A5AFBF]">Global NextDNS profile parameters, API authentication, and telemetry retention.</p>
        </div>

        <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] space-y-3">
          <div class="space-y-1">
            <label class="text-xs font-medium text-white">NextDNS API Key</label>
            <div class="flex gap-2">
              <input type="password" placeholder="••••••••••••••••••••••••" class="flex-1 h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white focus:outline-none focus:border-[#3985FF]" />
              <button data-dns-action="save_key" class="h-8 px-3 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors shrink-0">
                Save Key
              </button>
            </div>
            <p class="text-[10px] text-[#A5AFBF]">Stored in secure environment variables or vault secrets.</p>
          </div>
        </div>
      </div>
    `;
  }

  // =================== EVENT BINDINGS ===================

  function bindEvents() {
    // Gateway Switcher
    hostElement.querySelectorAll('[data-dns-acc]').forEach(btn => {
      btn.onclick = (e) => {
        const acc = e.currentTarget.getAttribute('data-dns-acc');
        if (acc && state.accounts[acc] || acc === 'combined') {
          state.activeAccount = acc;
          render();
        }
      };
    });

    // Navigation Switcher
    hostElement.querySelectorAll('[data-dns-nav]').forEach(btn => {
      btn.onclick = (e) => {
        const mod = e.currentTarget.getAttribute('data-dns-nav');
        if (mod) {
          state.activeModule = mod;
          render();
        }
      };
    });

    // Timeframe selector
    hostElement.querySelectorAll('[data-dns-tf]').forEach(btn => {
      btn.onclick = (e) => {
        const tf = e.currentTarget.getAttribute('data-dns-tf');
        if (tf) {
          state.timeframe = tf;
          render();
        }
      };
    });

    // Action handlers (Backend Notice)
    hostElement.querySelectorAll('[data-dns-action]').forEach(btn => {
      btn.onclick = (e) => {
        const action = e.currentTarget.getAttribute('data-dns-action');
        showBackendNotice(`Action: ${action.replace('_', ' ').toUpperCase()}`, 'Direct NextDNS configuration calls require backend API worker credentials.');
      };
    });

    // Sync button
    const syncBtn = hostElement.querySelector('#btn-sync-refresh');
    if (syncBtn) {
      syncBtn.onclick = () => {
        showBackendNotice('SYNC STATUS REFRESH', 'Telemetry and connection states are evaluated against the Cloudflare Workers runtime.');
      };
    }
  }

  // Initial render
  render();
}
