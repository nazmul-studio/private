/**
 * PRIVATE VOLT — NEXTDNS CONTROL CENTER CONTROLLER (PRODUCTION REDESIGN)
 * 
 * Strict Frontend-Only Implementation conforming to 9-page Master Prompt.
 * - Ash & Graphite foundation (#171B25, #1C2230, #242B39, #2B3343, #343E50) with refined accents.
 * - Completely mobile-friendly: zero sticky collision, zero overflow, fully responsive.
 * - Both Router 01 and Router 02 start strictly as 'Not connected' with null profile.
 * - Zero mock data, no fake domains, no simulated charts, honest empty states across all 11 modules.
 * - All backend-dependent controls visibly disabled with honest integration notices.
 */

import {
  DNS_MODULES,
  SECURITY_CONTROLS_CATALOG,
  PRIVACY_LISTS_CATALOG,
  PARENTAL_CATEGORIES_CATALOG,
  APPS_CATALOG,
  createInitialAccountState
} from './contracts.js';

// Enterprise SVG Icon Library (viewBox 24x24)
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
  lock: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>`,
  refresh: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>`,
  plus: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>`
};

/**
 * State store for DNS Control Center
 * Initial state: Both routers are strictly 'not_connected' with null profile.
 */
export class DnsControlCenterState {
  constructor() {
    this.accounts = {
      router_01: createInitialAccountState('router_01', 'Router 01', 'not_connected'),
      router_02: createInitialAccountState('router_02', 'Router 02', 'not_connected')
    };
    this.activeAccount = 'router_01'; // 'router_01' | 'router_02' | 'combined'
    this.activeModule = 'overview'; // One of the 11 DNS_MODULES ids
    this.timeframe = '24h';
    this.searchQuery = '';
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
  let modalContainer = document.getElementById('dns-dialog-root');
  if (!modalContainer) {
    modalContainer = document.createElement('div');
    modalContainer.id = 'dns-dialog-root';
    document.body.appendChild(modalContainer);
  }

  const showBackendNotice = (actionTitle, details = 'This action will be available after backend integration. A separate secure backend and official NextDNS API integration are required.') => {
    modalContainer.innerHTML = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fadeIn">
        <div class="bg-[#242B39] border border-[#343E50] rounded-xl max-w-sm w-full p-4 space-y-3 shadow-2xl">
          <div class="flex items-center justify-between pb-2 border-b border-[#343E50]/70">
            <div class="flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-[#F2AD45]"></span>
              <h3 class="text-xs font-semibold text-white tracking-wide">BACKEND REQUIRED</h3>
            </div>
            <button id="btn-close-dns-dialog" class="text-[#A5AFBF] hover:text-white p-1 rounded hover:bg-[#171B25]">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="space-y-1.5 text-xs text-[#A5AFBF]">
            <p class="font-medium text-[#F1F3F7]">${actionTitle}</p>
            <p class="text-[11px] leading-relaxed text-[#A5AFBF]">${details}</p>
          </div>
          <div class="p-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-[10px] font-mono text-[#F2AD45]">
            Action not executed · Awaiting backend NextDNS API integration
          </div>
          <div class="pt-1 flex justify-end">
            <button onclick="document.getElementById('dns-dialog-root').innerHTML=''" class="px-3 py-1 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors">
              Close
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
      <div class="dns-control-center-shell w-full min-h-[calc(100vh-5rem)] text-[#F1F3F7] bg-[#171B25] flex flex-col md:flex-row antialiased font-sans rounded-xl border border-[#343E50]/70 overflow-hidden">
        
        <!-- DESKTOP SLIM SIDEBAR (Hidden on Mobile) -->
        <aside class="hidden md:flex w-52 bg-[#1C2230] border-r border-[#343E50] shrink-0 flex-col justify-between select-none p-3 space-y-4">
          <div class="space-y-3">
            
            <!-- Gateway / Account Switcher -->
            <div class="p-2.5 rounded-lg bg-[#242B39] border border-[#343E50] space-y-2">
              <div class="flex items-center justify-between text-[10px] font-mono text-[#A5AFBF] px-0.5">
                <span>GATEWAYS</span>
                <span class="flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
                  <span class="text-[9px]">${isConn ? 'Online' : 'Offline'}</span>
                </span>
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

            <!-- Navigation Modules List (11 Modules) -->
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
          <div class="pt-2 border-t border-[#343E50]/70 flex items-center justify-between text-[10px] font-mono text-[#A5AFBF]/70 px-1">
            <span class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
              <span>NextDNS Client</span>
            </span>
            <span>Frontend</span>
          </div>
        </aside>

        <!-- MAIN VIEW CONTAINER -->
        <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">

          <!-- MOBILE NAVIGATION CARD (Relative in normal flow: ZERO collision with top app header) -->
          <div class="md:hidden w-full bg-[#1C2230] border-b border-[#343E50] p-2.5 space-y-2 shrink-0">
            
            <!-- Mobile Gateway & Account Switcher Strip -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span>
                <span class="text-xs font-semibold text-white truncate">${activeModDef.label}</span>
              </div>

              <!-- Compact Account Switcher Pills -->
              <div class="flex items-center gap-1 shrink-0 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50]">
                <button data-dns-acc="router_01" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'router_01' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF]'}">
                  Router 01
                </button>
                <button data-dns-acc="router_02" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'router_02' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF]'}">
                  Router 02
                </button>
                <button data-dns-acc="combined" class="px-2 py-0.5 rounded text-[10px] font-medium transition-all ${state.activeAccount === 'combined' ? 'bg-[#795CFF] text-white' : 'text-[#A5AFBF]'}">
                  Both
                </button>
              </div>
            </div>

            <!-- Mobile Horizontal Scrolling Module Pills -->
            <div class="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 px-1 bg-[#171B25] rounded-lg border border-[#343E50]/70">
              ${DNS_MODULES.map(m => {
                const isActive = state.activeModule === m.id;
                return `
                  <button data-dns-nav="${m.id}" class="shrink-0 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all flex items-center gap-1.5 ${isActive ? 'bg-[#3985FF] text-white shadow-xs' : 'text-[#A5AFBF] hover:text-white hover:bg-[#242B39]'}">
                    <span class="${isActive ? 'text-white' : 'text-[#3985FF]'}">${ICONS[m.icon] || ICONS.overview}</span>
                    <span class="whitespace-nowrap">${m.label}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
          
          <!-- Desktop Top Header -->
          <header class="hidden md:flex h-11 px-4 bg-[#1C2230]/90 border-b border-[#343E50] items-center justify-between shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2 h-2 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'} shrink-0"></span>
              <h1 class="text-xs font-semibold text-[#F1F3F7] truncate">${activeModDef.label}</h1>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171B25] text-[#16B8D4] border border-[#343E50]">
                ${state.activeAccount === 'combined' ? 'Combined View' : state.activeAccount === 'router_01' ? 'Router 01 (Physical Gateway)' : 'Router 02 (Mesh Node)'}
              </span>
            </div>

            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1 bg-[#171B25] p-0.5 rounded-lg border border-[#343E50] text-[10px] font-mono">
                ${['Today', '24h', '7d', '30d'].map(tf => `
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

          <!-- Module Body Stage -->
          <div class="p-3 sm:p-4 max-w-7xl w-full mx-auto space-y-3 min-w-0">
            ${renderActiveModule(state)}
          </div>
        </main>
      </div>
    `;

    bindEvents();
  }

  function renderActiveModule(st) {
    if (st.activeAccount === 'combined' && st.activeModule === 'overview') {
      return renderCombinedOverview(st);
    }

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

  /**
   * 1. Overview Dashboard (Strict zero-mock-data truthful states)
   */
  function renderOverview(st) {
    const acc = st.getCurrentAccount();
    const isConn = acc.connectionStatus === 'connected';

    return `
      <div class="space-y-3 animate-fadeIn">
        
        <!-- Account Connection & Profile Banner -->
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 rounded-lg ${isConn ? 'bg-[#20C982]/15 text-[#20C982] border border-[#20C982]/30' : 'bg-[#ED727C]/15 text-[#ED727C] border border-[#ED727C]/30'} flex items-center justify-center shrink-0">
              ${ICONS.overview}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-xs sm:text-sm font-semibold text-white truncate">${acc.name}</span>
                <span class="px-2 py-0.5 rounded text-[10px] font-mono ${isConn ? 'bg-[#20C982]/20 text-[#20C982]' : 'bg-[#ED727C]/20 text-[#ED727C]'}">
                  ${isConn ? 'Connected' : 'Not connected'}
                </span>
              </div>
              <div class="text-[11px] font-mono text-[#A5AFBF] truncate mt-0.5">
                Profile: <span class="text-[#A5AFBF]">No profile loaded</span> · NextDNS API required
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button data-dns-action="connect_api" class="px-3 py-1.5 rounded-lg bg-[#3985FF] hover:bg-[#3985FF]/90 text-white text-xs font-medium transition-colors">
              Connect API Key
            </button>
          </div>
        </div>

        <!-- 4 Primary Metrics Cards (Truthful Unavailable Defaults) -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          
          <!-- Total Queries (Electric Blue) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] space-y-1.5 shadow-xs">
            <div class="flex items-center justify-between text-[#3985FF]">
              <span class="text-[10px] font-medium text-[#A5AFBF] uppercase tracking-wider">Total Queries</span>
              ${ICONS.analytics}
            </div>
            <div class="text-sm sm:text-base font-bold text-white">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]">—</div>
          </div>

          <!-- Blocked Queries (Emerald) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] space-y-1.5 shadow-xs">
            <div class="flex items-center justify-between text-[#20C982]">
              <span class="text-[10px] font-medium text-[#A5AFBF] uppercase tracking-wider">Blocked Queries</span>
              ${ICONS.security}
            </div>
            <div class="text-sm sm:text-base font-bold text-white">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]">—</div>
          </div>

          <!-- Allowed Queries (Indigo) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] space-y-1.5 shadow-xs">
            <div class="flex items-center justify-between text-[#795CFF]">
              <span class="text-[10px] font-medium text-[#A5AFBF] uppercase tracking-wider">Allowed Queries</span>
              ${ICONS.allowlist}
            </div>
            <div class="text-sm sm:text-base font-bold text-white">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]">—</div>
          </div>

          <!-- DNS Status (Cyan) -->
          <div class="rounded-xl p-3 bg-[#242B39] border border-[#343E50] space-y-1.5 shadow-xs">
            <div class="flex items-center justify-between text-[#16B8D4]">
              <span class="text-[10px] font-medium text-[#A5AFBF] uppercase tracking-wider">DNS Status</span>
              ${ICONS.configurations}
            </div>
            <div class="text-sm sm:text-base font-bold text-white">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]">Not connected</div>
          </div>
        </div>

        <!-- Query Activity Telemetry Card (Truthful Empty State) -->
        <div class="rounded-xl p-3.5 sm:p-4 bg-[#242B39] border border-[#343E50] space-y-3 shadow-xs">
          <div class="flex items-center justify-between pb-2 border-b border-[#343E50]/60">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-white">Query Activity</span>
              <span class="text-[10px] font-mono text-[#A5AFBF]">Telemetry</span>
            </div>
            <span class="text-[10px] font-mono text-[#A5AFBF]">Awaiting Stream</span>
          </div>

          <div class="h-32 sm:h-40 w-full rounded-lg bg-[#171B25] border border-[#343E50]/70 flex flex-col items-center justify-center p-4 text-center space-y-1.5">
            <div class="w-8 h-8 rounded-full bg-[#2B3343] flex items-center justify-center text-[#A5AFBF]">
              ${ICONS.analytics}
            </div>
            <div class="text-xs font-medium text-[#F1F3F7]">No telemetry recorded · Awaiting backend integration</div>
            <p class="text-[11px] text-[#A5AFBF] max-w-md">
              Telemetry charts populate automatically upon connecting NextDNS credentials to the secure backend.
            </p>
          </div>
        </div>

        <!-- Security Status & Quick Navigation Links -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          
          <!-- Security Posture -->
          <div class="rounded-xl p-3.5 bg-[#242B39] border border-[#343E50] space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-white">Security Status</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/15 text-[#F2AD45]">Not loaded</span>
            </div>
            <p class="text-[11px] text-[#A5AFBF] leading-relaxed">
              Threat intelligence, AI-driven threat detection, and DNSSEC protection will be loaded from your NextDNS account.
            </p>
            <div class="pt-1">
              <button data-dns-nav="security" class="py-1 px-3 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-xs font-medium transition-colors">
                View 14 Security Controls
              </button>
            </div>
          </div>

          <!-- Quick Access Modules -->
          <div class="rounded-xl p-3.5 bg-[#242B39] border border-[#343E50] space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-white">Quick Access</span>
              <span class="text-[10px] font-mono text-[#16B8D4]">NextDNS Modules</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <button data-dns-nav="privacy" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Privacy Lists</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">Blocklists</div>
              </button>
              <button data-dns-nav="parental" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Parental</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">App & filter</div>
              </button>
              <button data-dns-nav="denylist" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">Denylist</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">Custom blocks</div>
              </button>
              <button data-dns-nav="rewrites" class="p-2 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-left transition-colors">
                <div class="text-[11px] font-medium text-white truncate">DNS Rewrites</div>
                <div class="text-[9px] font-mono text-[#A5AFBF]">A/AAAA mappings</div>
              </button>
            </div>
          </div>

        </div>

      </div>
    `;
  }

  /**
   * Combined Overview (Comparing Router 01 vs Router 02)
   */
  function renderCombinedOverview(st) {
    const r1 = st.accounts.router_01;
    const r2 = st.accounts.router_02;

    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-[#795CFF]"></span>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Combined Overview · Router 01 vs Router 02</h2>
          </div>
          <p class="text-[11px] text-[#A5AFBF]">
            Comparing both physical gateway accounts side by side. Accounts remain completely isolated in data and configurations.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          
          <!-- Router 01 Card -->
          <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-[#343E50]/60">
              <span class="text-xs font-semibold text-white">${r1.name}</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#ED727C]/20 text-[#ED727C]">Not connected</span>
            </div>
            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Profile:</span><span class="font-mono text-white">No profile loaded</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Total Queries:</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Blocked Queries:</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">DNS Status:</span><span class="font-mono text-[#ED727C]">Not connected</span></div>
            </div>
            <button data-dns-acc="router_01" class="w-full py-1.5 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-xs font-medium transition-colors">
              Manage Router 01
            </button>
          </div>

          <!-- Router 02 Card -->
          <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-[#343E50]/60">
              <span class="text-xs font-semibold text-white">${r2.name}</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#ED727C]/20 text-[#ED727C]">Not connected</span>
            </div>
            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Profile:</span><span class="font-mono text-white">No profile loaded</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Total Queries:</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">Blocked Queries:</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between text-[11px]"><span class="text-[#A5AFBF]">DNS Status:</span><span class="font-mono text-[#ED727C]">Not connected</span></div>
            </div>
            <button data-dns-acc="router_02" class="w-full py-1.5 rounded-lg bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-xs font-medium transition-colors">
              Manage Router 02
            </button>
          </div>

        </div>

        <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] text-center text-xs text-[#A5AFBF]">
          Bulk management and synchronized configuration will be enabled once real NextDNS API accounts are connected.
        </div>
      </div>
    `;
  }

  /**
   * 2. Configurations Module
   */
  function renderConfigurations(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Configurations</h2>
            <p class="text-[11px] text-[#A5AFBF]">Connection endpoints and encrypted protocol bindings for ${acc.name}.</p>
          </div>
          <button data-dns-action="new_profile" class="px-2.5 py-1 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium self-start sm:self-auto">
            + New Profile (Backend required)
          </button>
        </div>

        <!-- Connection Endpoints Guidance (Read-Only Guidance) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-HTTPS (DoH)</span>
            <div class="font-mono text-[#A5AFBF] text-[11px] truncate bg-[#171B25] p-2 rounded border border-[#343E50]">
              https://dns.nextdns.io/&lt;profile-awaiting-backend&gt;
            </div>
          </div>
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-TLS (DoT)</span>
            <div class="font-mono text-[#A5AFBF] text-[11px] truncate bg-[#171B25] p-2 rounded border border-[#343E50]">
              &lt;profile-awaiting-backend&gt;.dns.nextdns.io
            </div>
          </div>
        </div>

        <!-- Honest Empty State -->
        <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1.5">
          <div class="text-xs font-medium text-white">Status: Not loaded</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-md mx-auto">
            Profiles for ${acc.name} will be retrieved upon connecting your NextDNS account API key.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 3. Security Module (All 14 Controls, Not Loaded / Backend Required)
   */
  function renderSecurity(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Security & Threat Intelligence</h2>
            <p class="text-[11px] text-[#A5AFBF]">Account: ${acc.name} · State: Not loaded / Backend required</p>
          </div>
          <span class="px-2.5 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/20 text-[#F2AD45] border border-[#F2AD45]/40 self-start sm:self-auto">
            Backend Required
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${SECURITY_CONTROLS_CATALOG.map(ctrl => `
            <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium text-white">${ctrl.name}</span>
                </div>
                <div class="text-[11px] text-[#A5AFBF] mt-0.5 leading-relaxed">${ctrl.description}</div>
                <div class="mt-1 text-[10px] font-mono text-[#F2AD45]">Status: Not loaded</div>
              </div>
              <button data-dns-action="sec_toggle" data-id="${ctrl.id}" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed">
                Disabled
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  /**
   * 4. Privacy & Blocklists
   */
  function renderPrivacy(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Privacy & Blocklists</h2>
            <p class="text-[11px] text-[#A5AFBF]">Active Blocklists: Not loaded · Awaiting backend integration</p>
          </div>
          <button data-dns-action="add_blocklist" class="px-2.5 py-1 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium self-start sm:self-auto">
            + Add Blocklist (Backend required)
          </button>
        </div>

        <!-- Honest Empty State for Active Blocklists -->
        <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-1.5">
          <div class="text-xs font-medium text-white">No blocklists loaded</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-md mx-auto">
            Blocklist subscriptions will be loaded once NextDNS credentials are connected for ${acc.name}.
          </p>
        </div>

        <!-- Curated Blocklist Specifications Reference -->
        <div class="space-y-2">
          <div class="text-xs font-semibold text-white px-0.5">Available Catalog Profiles (Pending API Connection)</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${PRIVACY_LISTS_CATALOG.map(item => `
              <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-medium text-white">${item.name}</div>
                  <div class="text-[11px] text-[#A5AFBF] mt-0.5">${item.description}</div>
                  <div class="mt-1 text-[10px] font-mono text-[#A5AFBF]">Status: Not loaded</div>
                </div>
                <button data-dns-action="sub_list" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed">
                  Add
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 5. Parental Controls
   */
  function renderParental(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Parental Controls</h2>
            <p class="text-[11px] text-[#A5AFBF]">Content filtering and application restriction for ${acc.name}.</p>
          </div>
          <span class="px-2.5 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/20 text-[#F2AD45] border border-[#F2AD45]/40 self-start sm:self-auto">
            Backend Required
          </span>
        </div>

        <!-- Content Categories -->
        <div class="space-y-2">
          <div class="text-xs font-semibold text-white px-0.5">Restricted Categories</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${PARENTAL_CATEGORIES_CATALOG.map(cat => `
              <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-medium text-white">${cat.name}</div>
                  <div class="text-[11px] text-[#A5AFBF] mt-0.5">${cat.description}</div>
                  <div class="mt-1 text-[10px] font-mono text-[#F2AD45]">Status: Not loaded</div>
                </div>
                <button data-dns-action="toggle_parental" class="shrink-0 px-2 py-1 rounded text-[10px] font-medium bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed">
                  Disabled
                </button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Applications Catalog -->
        <div class="space-y-2 pt-2">
          <div class="text-xs font-semibold text-white px-0.5">Application Blocking</div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            ${APPS_CATALOG.map(app => `
              <div class="p-2.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col justify-between">
                <div>
                  <div class="text-xs font-medium text-white truncate">${app.name}</div>
                  <div class="text-[10px] font-mono text-[#A5AFBF] truncate">${app.category}</div>
                </div>
                <div class="mt-2 flex items-center justify-between text-[10px]">
                  <span class="text-[#F2AD45]">Not loaded</span>
                  <button data-dns-action="toggle_app" class="px-1.5 py-0.5 rounded bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed">
                    Block
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 6. Denylist Module
   */
  function renderDenylist(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Denylist</h2>
            <p class="text-[11px] text-[#A5AFBF]">Explicit domain blocking rules for ${acc.name}.</p>
          </div>
          <div class="flex items-center gap-1.5 self-start sm:self-auto">
            <input type="text" placeholder="Enter domain to block" class="h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white placeholder-[#A5AFBF]/60 focus:outline-none focus:border-[#3985FF]" />
            <button data-dns-action="add_denylist" class="h-8 px-3 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium">
              Block
            </button>
          </div>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF]">
            ${ICONS.denylist}
          </div>
          <div class="text-xs font-medium text-white">No blocked domains yet</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            Awaiting backend integration · Real domain entries will appear once connected to the NextDNS account API.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 7. Allowlist Module
   */
  function renderAllowlist(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Allowlist</h2>
            <p class="text-[11px] text-[#A5AFBF]">Trusted domain exceptions for ${acc.name}.</p>
          </div>
          <div class="flex items-center gap-1.5 self-start sm:self-auto">
            <input type="text" placeholder="Enter domain to allow" class="h-8 px-2.5 rounded-lg bg-[#171B25] border border-[#343E50] text-xs text-white placeholder-[#A5AFBF]/60 focus:outline-none focus:border-[#3985FF]" />
            <button data-dns-action="add_allowlist" class="h-8 px-3 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium">
              Allow
            </button>
          </div>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF]">
            ${ICONS.allowlist}
          </div>
          <div class="text-xs font-medium text-white">No allowed domains yet</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            Awaiting backend integration · Whitelisted domains will synchronize when the NextDNS API is active.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 8. Analytics Module
   */
  function renderAnalytics(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Traffic Analytics</h2>
            <p class="text-[11px] text-[#A5AFBF]">Account: ${acc.name} · Range: ${st.timeframe}</p>
          </div>
          <span class="px-2.5 py-0.5 rounded text-[10px] font-mono bg-[#171B25] text-[#16B8D4] border border-[#343E50] self-start sm:self-auto">
            Awaiting Backend
          </span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50]">
            <span class="text-[10px] font-mono text-[#A5AFBF] uppercase block">Total Queries</span>
            <span class="text-sm font-bold text-white mt-1 block">Unavailable</span>
            <span class="text-[9px] font-mono text-[#A5AFBF]">—</span>
          </div>
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50]">
            <span class="text-[10px] font-mono text-[#A5AFBF] uppercase block">Blocked Queries</span>
            <span class="text-sm font-bold text-white mt-1 block">Unavailable</span>
            <span class="text-[9px] font-mono text-[#A5AFBF]">—</span>
          </div>
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50]">
            <span class="text-[10px] font-mono text-[#A5AFBF] uppercase block">Encrypted %</span>
            <span class="text-sm font-bold text-white mt-1 block">Unavailable</span>
            <span class="text-[9px] font-mono text-[#A5AFBF]">—</span>
          </div>
          <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50]">
            <span class="text-[10px] font-mono text-[#A5AFBF] uppercase block">Active Devices</span>
            <span class="text-sm font-bold text-white mt-1 block">Unavailable</span>
            <span class="text-[9px] font-mono text-[#A5AFBF]">—</span>
          </div>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF]">
            ${ICONS.analytics}
          </div>
          <div class="text-xs font-medium text-white">No analytics data available</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            Waiting for backend integration · Charts and protocol distributions will populate once real DNS telemetry is available.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 9. Live Logs Module
   */
  function renderLiveLogs(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-xs sm:text-sm font-semibold text-white">Live DNS Logs</h2>
              <span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#ED727C]/20 text-[#ED727C]">Disconnected</span>
            </div>
            <p class="text-[11px] text-[#A5AFBF]">Real-time query inspection for ${acc.name}.</p>
          </div>
          <div class="flex items-center gap-2 self-start sm:self-auto">
            <button data-dns-action="logs_stream" class="px-3 py-1 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium">
              Start Stream (Backend required)
            </button>
          </div>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF]">
            ${ICONS.logs}
          </div>
          <div class="text-xs font-medium text-white">Live stream disconnected · No logs available</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            Connect NextDNS API credentials to the secure backend to stream live DNS query telemetry.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 10. DNS Rewrites Module
   */
  function renderRewrites(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">DNS Rewrites</h2>
            <p class="text-[11px] text-[#A5AFBF]">Custom A and AAAA record overrides for ${acc.name}.</p>
          </div>
          <button data-dns-action="add_rewrite" class="px-2.5 py-1 rounded-lg bg-[#3985FF]/60 text-white/80 cursor-not-allowed text-xs font-medium self-start sm:self-auto">
            + Add Rewrite (Backend required)
          </button>
        </div>

        <div class="p-8 rounded-xl bg-[#242B39] border border-[#343E50] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-[#171B25] flex items-center justify-center text-[#A5AFBF]">
            ${ICONS.rewrites}
          </div>
          <div class="text-xs font-medium text-white">No DNS rewrites configured</div>
          <p class="text-[11px] text-[#A5AFBF] max-w-sm mx-auto">
            Awaiting backend integration · Custom domain mappings will be stored securely via the NextDNS API.
          </p>
        </div>
      </div>
    `;
  }

  /**
   * 11. Settings & Setup Module
   */
  function renderSettings(st) {
    const acc = st.getCurrentAccount();
    return `
      <div class="space-y-3 animate-fadeIn">
        <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
          <div>
            <h2 class="text-xs sm:text-sm font-semibold text-white">Settings & Setup</h2>
            <p class="text-[11px] text-[#A5AFBF]">Router binding, logging policies and protocol configuration for ${acc.name}.</p>
          </div>
          <span class="px-2.5 py-0.5 rounded text-[10px] font-mono bg-[#F2AD45]/20 text-[#F2AD45] border border-[#F2AD45]/40 self-start sm:self-auto">
            Backend Required
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          
          <!-- Logging Policies -->
          <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-2.5">
            <span class="text-xs font-semibold text-white">Query Logging</span>
            <div class="space-y-2 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-[#A5AFBF]">Enable Logs</span>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#A5AFBF]">Log Client IP</span>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#A5AFBF]">Log Retention</span>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[#A5AFBF]">Storage Location</span>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
            </div>
            <button data-dns-action="save_logs_settings" class="w-full mt-1 py-1 rounded bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed text-xs">
              Save Settings (Disabled)
            </button>
          </div>

          <!-- Performance Features -->
          <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-2.5">
            <span class="text-xs font-semibold text-white">Performance Optimizations</span>
            <div class="space-y-2 text-xs">
              <div class="flex items-center justify-between">
                <div>
                  <div class="text-white font-medium">EDNS Client Subnet</div>
                  <div class="text-[10px] text-[#A5AFBF]">Route queries to nearest CDN edge</div>
                </div>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
              <div class="flex items-center justify-between">
                <div>
                  <div class="text-white font-medium">Cache Boost</div>
                  <div class="text-[10px] text-[#A5AFBF]">Aggressive caching for low latency</div>
                </div>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
              <div class="flex items-center justify-between">
                <div>
                  <div class="text-white font-medium">CNAME Flattening</div>
                  <div class="text-[10px] text-[#A5AFBF]">Reduce round-trip lookups</div>
                </div>
                <span class="text-[10px] font-mono text-[#F2AD45]">Not loaded</span>
              </div>
            </div>
            <button data-dns-action="save_perf_settings" class="w-full mt-1 py-1 rounded bg-[#171B25] text-[#A5AFBF]/60 border border-[#343E50] cursor-not-allowed text-xs">
              Save Settings (Disabled)
            </button>
          </div>

        </div>

        <!-- Setup Instructions (Read-Only) -->
        <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] space-y-2 text-xs">
          <span class="font-semibold text-white">Physical Router Setup Guidance</span>
          <p class="text-[11px] text-[#A5AFBF] leading-relaxed">
            To configure ${acc.name} at the router level, enter your NextDNS profile DoH or DoT endpoint into your router's DNS settings (such as Asus Merlin, OpenWrt, pfSense, or UniFi). Profile endpoints will be generated once NextDNS is connected.
          </p>
        </div>
      </div>
    `;
  }

  // =================== EVENT BINDINGS ===================

  function bindEvents() {
    // Account Switcher buttons
    hostElement.querySelectorAll('[data-dns-acc]').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        const accId = btn.getAttribute('data-dns-acc');
        if (accId && state.activeAccount !== accId) {
          state.activeAccount = accId;
          render();
        }
      };
    });

    // Navigation buttons
    hostElement.querySelectorAll('[data-dns-nav]').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        const modId = btn.getAttribute('data-dns-nav');
        if (modId && state.activeModule !== modId) {
          state.activeModule = modId;
          render();
        }
      };
    });

    // Timeframe filter buttons
    hostElement.querySelectorAll('[data-dns-tf]').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        const tf = btn.getAttribute('data-dns-tf');
        if (tf) {
          state.timeframe = tf;
          render();
        }
      };
    });

    // Disabled Backend Actions
    hostElement.querySelectorAll('[data-dns-action]').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        const act = btn.getAttribute('data-dns-action');
        showBackendNotice(`Action: ${act}`);
      };
    });

    // Refresh sync status
    const refreshBtn = hostElement.querySelector('#btn-sync-refresh');
    if (refreshBtn) {
      refreshBtn.onclick = (e) => {
        e.preventDefault();
        showBackendNotice('NextDNS Sync', 'Account status check deferred. NextDNS API credentials must be configured on the server-side worker.');
      };
    }
  }

  // Initial render
  render();
}
