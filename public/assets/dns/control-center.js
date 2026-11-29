/**
 * PRIVATE VOLT — NEXTDNS CONTROL CENTER CONTROLLER
 * 
 * Enterprise SaaS UI presentation layer for NextDNS.
 * Implements:
 * - Ash & Graphite foundation with Electric Blue, Indigo, Emerald, Cyan, Amber, Coral accents.
 * - Two independent accounts (Router 01 & Router 02) + Combined Overview.
 * - All 11 navigation modules with truthful zero-mock-data empty states.
 * - Interactive switching, search filtering, and informative backend-required modals.
 */

import {
  DNS_MODULES,
  SECURITY_CONTROLS_CATALOG,
  PRIVACY_LISTS_CATALOG,
  PARENTAL_CATEGORIES_CATALOG,
  APPS_CATALOG,
  createInitialAccountState
} from './contracts.js';

// SVG Icon Library for consistent enterprise design
const ICONS = {
  overview: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>`,
  configurations: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>`,
  security: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>`,
  privacy: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>`,
  parental: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>`,
  denylist: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/></svg>`,
  allowlist: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
  analytics: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>`,
  logs: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16"/></svg>`,
  rewrites: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>`,
  settings: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>`,
  router: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 18h.01M10 18h.01M14 18h.01"/><path d="M6 14V6a2 2 0 012-2h8a2 2 0 012 2v8"/></svg>`,
  bolt: `<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  globe: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>`,
  info: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`,
  check: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>`,
  chevronDown: `<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>`,
  switchAccount: `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>`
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
    this.activeModule = 'overview';
    this.timeframe = '24h';
    this.searchQuery = '';
    this.securityFilter = 'all';
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      try { fn(this); } catch (e) { console.error('DNS State listener error', e); }
    }
  }

  setActiveAccount(acc) {
    this.activeAccount = acc;
    this.notify();
  }

  setActiveModule(mod) {
    this.activeModule = mod;
    this.searchQuery = '';
    this.notify();
  }

  setTimeframe(tf) {
    this.timeframe = tf;
    this.notify();
  }

  setSearchQuery(q) {
    this.searchQuery = q.toLowerCase();
    this.notify();
  }

  setSecurityFilter(f) {
    this.securityFilter = f;
    this.notify();
  }
}

/**
 * Initialize DNS Control Center into target DOM element
 * @param {HTMLElement} hostElement 
 * @param {Object} [options]
 * @returns {Function} cleanup function
 */
export function initDnsControlCenter(hostElement, options = {}) {
  const state = new DnsControlCenterState();
  if (options.initialModule) state.activeModule = options.initialModule;
  if (options.initialAccount) state.activeAccount = options.initialAccount;

  // Global Dialog Container for informative Backend-Required modals
  let modalContainer = document.getElementById('dns-modal-root');
  if (!modalContainer) {
    modalContainer = document.createElement('div');
    modalContainer.id = 'dns-modal-root';
    document.body.appendChild(modalContainer);
  }

  const showBackendRequiredDialog = (actionName = 'This action') => {
    modalContainer.innerHTML = `
      <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
        <div class="w-full max-w-md rounded-2xl p-6 bg-[#242B39] border border-[#343E50] shadow-2xl text-left space-y-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
              </svg>
            </div>
            <div>
              <h4 class="text-sm font-semibold text-[#F1F3F7]">Backend Integration Required</h4>
              <p class="text-xs text-[#A5AFBF]">Strict Frontend-Only Security Boundary</p>
            </div>
          </div>
          <div class="p-3.5 rounded-xl bg-[#171B25] border border-[#343E50]/70 text-xs text-[#A5AFBF] leading-relaxed space-y-2">
            <p><span class="text-[#F1F3F7] font-medium">${actionName}</span> requires official NextDNS server-side API integration.</p>
            <p>To preserve enterprise data integrity and security, this environment prohibits simulated network requests, mock storage, or fictitious state mutations.</p>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button id="btn-close-dns-dialog" class="px-4 py-2 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
              Understood
            </button>
          </div>
        </div>
      </div>
    `;
    const btn = document.getElementById('btn-close-dns-dialog');
    if (btn) btn.onclick = () => { modalContainer.innerHTML = ''; };
  };

  function render() {
    hostElement.innerHTML = `
      <div class="dns-control-center-shell w-full min-h-screen text-[#F1F3F7] bg-[#171B25] flex flex-col md:flex-row antialiased font-sans">
        
        <!-- SIDEBAR -->
        <aside class="w-full md:w-64 bg-[#1C2230] border-r border-[#343E50] shrink-0 flex flex-col justify-between">
          <div class="p-4 space-y-4">
            
            <!-- Brand Badge -->
            <div class="flex items-center gap-3 px-2 py-1">
              <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#3985FF] to-[#16B8D4] flex items-center justify-center text-white shadow-md">
                ${ICONS.bolt}
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold tracking-tight text-[#F1F3F7] leading-none">Private Volt</div>
                <div class="text-[11px] font-mono text-[#16B8D4] mt-1">DNS Control Center</div>
              </div>
            </div>

            <!-- Router Slot Picker Card in Sidebar -->
            <div class="p-2.5 rounded-xl bg-[#242B39] border border-[#343E50] space-y-2">
              <div class="flex items-center justify-between text-[11px] font-medium text-[#A5AFBF]">
                <span>PHYSICAL GATEWAY</span>
                <span class="w-2 h-2 rounded-full ${state.activeAccount === 'router_01' ? 'bg-[#20C982] shadow-[0_0_8px_#20C982]' : state.activeAccount === 'router_02' ? 'bg-[#ED727C]' : 'bg-[#795CFF]'}"></span>
              </div>
              <div class="flex gap-1">
                <button data-dns-acc="router_01" class="flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${state.activeAccount === 'router_01' ? 'bg-[#3985FF] text-white shadow' : 'bg-[#171B25] text-[#A5AFBF] hover:text-white'}">
                  Router 01
                </button>
                <button data-dns-acc="router_02" class="flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${state.activeAccount === 'router_02' ? 'bg-[#3985FF] text-white shadow' : 'bg-[#171B25] text-[#A5AFBF] hover:text-white'}">
                  Router 02
                </button>
              </div>
            </div>

            <!-- Navigation Modules List -->
            <nav class="space-y-1 text-xs">
              ${DNS_MODULES.map(m => {
                const isActive = state.activeModule === m.id;
                return `
                  <button data-dns-nav="${m.id}" class="w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium transition-all ${isActive ? 'bg-[#3985FF] text-white shadow-md' : 'text-[#A5AFBF] hover:text-[#F1F3F7] hover:bg-[#242B39]'}">
                    <div class="flex items-center gap-2.5">
                      <span class="${isActive ? 'text-white' : 'text-[#3985FF]'}">${ICONS[m.icon] || ICONS.overview}</span>
                      <span>${m.label}</span>
                    </div>
                    ${isActive ? `<span class="w-1.5 h-1.5 rounded-full bg-white"></span>` : ''}
                  </button>
                `;
              }).join('')}
            </nav>
          </div>

          <!-- Sidebar Footer Status Pill -->
          <div class="p-4 space-y-3 border-t border-[#343E50]/70">
            <div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50] flex items-center gap-3">
              <div class="w-7 h-7 rounded-lg bg-[#20C982]/15 text-[#20C982] flex items-center justify-center shrink-0">
                ${ICONS.check}
              </div>
              <div class="min-w-0">
                <div class="text-xs font-semibold text-[#F1F3F7]">NextDNS Protection</div>
                <div class="text-[10px] text-[#20C982] font-mono">Isolated Architecture</div>
              </div>
            </div>
            <div class="flex justify-between items-center text-[10px] font-mono text-[#A5AFBF]/80 px-1">
              <span>Private Volt v1.0.0</span>
              <span>Secure · Enterprise</span>
            </div>
          </div>
        </aside>

        <!-- MAIN CONTENT STAGE -->
        <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
          
          <!-- Compact Top Bar -->
          <header class="h-16 px-6 bg-[#1C2230]/80 border-b border-[#343E50] flex items-center justify-between shrink-0">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-[#3985FF]/10 text-[#3985FF] flex items-center justify-center shrink-0">
                ${ICONS.security}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <h1 class="text-sm font-semibold text-[#F1F3F7] truncate">NextDNS Control Center</h1>
                  <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#171B25] text-[#16B8D4] border border-[#343E50]">
                    ${state.activeAccount === 'combined' ? 'Combined Overview' : state.activeAccount === 'router_01' ? 'Router 01' : 'Router 02'}
                  </span>
                </div>
                <p class="text-xs text-[#A5AFBF] truncate hidden sm:block">Take control of your DNS. Block threats, protect your privacy, and browse safely.</p>
              </div>
            </div>

            <!-- Top Header Right Elements -->
            <div class="flex items-center gap-3 shrink-0">
              <button id="btn-theme-info" title="Ash High-Contrast Foundation" class="p-2 rounded-xl bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>
              </button>
              <button id="btn-notifications" title="System alerts" class="relative p-2 rounded-xl bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
                <span class="w-2 h-2 rounded-full bg-[#3985FF] absolute top-1.5 right-1.5"></span>
              </button>
              <div class="w-8 h-8 rounded-xl bg-[#3985FF] text-white flex items-center justify-center font-bold text-xs shadow-md">
                PV
              </div>
            </div>
          </header>

          <!-- Module Body -->
          <div class="p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
            ${renderActiveModule(state)}
          </div>
        </main>
      </div>
    `;

    bindEvents();
  }

  function renderActiveModule(st) {
    if (st.activeAccount === 'combined') {
      return renderCombinedOverview(st);
    }

    switch (st.activeModule) {
      case 'overview': return renderOverviewModule(st);
      case 'configurations': return renderConfigurationsModule(st);
      case 'security': return renderSecurityModule(st);
      case 'privacy': return renderPrivacyModule(st);
      case 'parental': return renderParentalModule(st);
      case 'denylist': return renderListModule(st, 'denylist');
      case 'allowlist': return renderListModule(st, 'allowlist');
      case 'analytics': return renderAnalyticsModule(st);
      case 'logs': return renderLogsModule(st);
      case 'rewrites': return renderRewritesModule(st);
      case 'settings': return renderSettingsModule(st);
      default: return renderOverviewModule(st);
    }
  }

  /**
   * 1. OVERVIEW MODULE (Matching Reference Layout Exactly)
   */
  function renderOverviewModule(st) {
    const currentAcc = st.accounts[st.activeAccount];
    const isConn = currentAcc.connectionStatus === 'connected';

    return `
      <!-- TOP ROW: Welcome Hero & Account Switcher -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        <!-- Welcome Hero Banner -->
        <div class="lg:col-span-8 rounded-2xl p-6 bg-gradient-to-r from-[#242B39] to-[#1C2230] border border-[#343E50] relative overflow-hidden flex flex-col justify-between shadow-sm min-h-[160px]">
          <div class="space-y-2 relative z-10">
            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ${isConn ? 'bg-[#20C982]/15 text-[#20C982] border border-[#20C982]/30' : 'bg-[#ED727C]/15 text-[#ED727C] border border-[#ED727C]/30'} text-[11px] font-mono">
              <span class="w-1.5 h-1.5 rounded-full ${isConn ? 'bg-[#20C982] animate-pulse' : 'bg-[#ED727C]'}"></span>
              <span>${isConn ? 'Connected' : 'Not Connected'}</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-bold text-white tracking-tight">Welcome back, Private Volt!</h2>
            <p class="text-xs sm:text-sm text-[#A5AFBF]">Your NextDNS control panel is ready.</p>
          </div>

          <!-- Stylized Electric Blue Wave Graphic Background -->
          <div class="absolute right-4 bottom-2 top-2 w-48 sm:w-64 opacity-90 pointer-events-none flex items-center justify-end">
            <svg class="w-full h-full text-[#3985FF]" viewBox="0 0 200 120" fill="none">
              <path d="M20 100 C 60 40, 120 110, 180 50 L 180 120 L 20 120 Z" fill="url(#blueWaveGrad)" opacity="0.3"/>
              <path d="M40 110 C 80 60, 140 100, 190 30" stroke="url(#blueWaveGrad)" stroke-width="3" stroke-linecap="round"/>
              <defs>
                <linearGradient id="blueWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#3985FF"/>
                  <stop offset="100%" stop-color="#16B8D4"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="absolute right-6 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-[#3985FF] to-[#16B8D4] p-0.5 shadow-[0_0_20px_rgba(57,133,255,0.3)]">
              <div class="w-full h-full bg-[#171B25] rounded-[14px] flex items-center justify-center text-[#3985FF]">
                ${ICONS.globe}
              </div>
            </div>
          </div>
        </div>

        <!-- Account Switcher Card -->
        <div class="lg:col-span-4 rounded-2xl p-5 bg-[#242B39] border border-[#343E50] flex flex-col justify-between shadow-sm space-y-3">
          <div class="flex items-center justify-between pb-1 border-b border-[#343E50]/60">
            <span class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Account Switcher</span>
            <span class="text-[#A5AFBF]">${ICONS.switchAccount}</span>
          </div>

          <div class="space-y-1.5">
            <!-- Router 01 Option -->
            <button data-dns-acc="router_01" class="w-full flex items-center justify-between p-2.5 rounded-xl border transition-all text-xs ${st.activeAccount === 'router_01' ? 'bg-[#2B3343] border-[#3985FF] text-white' : 'bg-[#171B25] border-transparent text-[#A5AFBF] hover:border-[#343E50]'}">
              <div class="flex items-center gap-2.5">
                <span class="w-2 h-2 rounded-full ${st.accounts.router_01.connectionStatus === 'connected' ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
                <span class="font-medium">Router 01</span>
              </div>
              ${st.activeAccount === 'router_01' ? `<span class="text-[#3985FF]">${ICONS.check}</span>` : ''}
            </button>

            <!-- Router 02 Option -->
            <button data-dns-acc="router_02" class="w-full flex items-center justify-between p-2.5 rounded-xl border transition-all text-xs ${st.activeAccount === 'router_02' ? 'bg-[#2B3343] border-[#3985FF] text-white' : 'bg-[#171B25] border-transparent text-[#A5AFBF] hover:border-[#343E50]'}">
              <div class="flex items-center gap-2.5">
                <span class="w-2 h-2 rounded-full ${st.accounts.router_02.connectionStatus === 'connected' ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
                <span class="font-medium">Router 02</span>
              </div>
              ${st.activeAccount === 'router_02' ? `<span class="text-[#3985FF]">${ICONS.check}</span>` : ''}
            </button>
          </div>

          <!-- Combined Overview Button -->
          <button data-dns-acc="combined" class="w-full py-2 px-3 rounded-xl bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] text-[#A5AFBF] hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-all">
            <span class="text-[#795CFF]">${ICONS.analytics}</span>
            <span>Combined Overview</span>
          </button>
        </div>

      </div>

      <!-- METRICS ROW: 4 Dedicated Cards with Honest Empty Values -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <!-- Total Queries (Electric Blue) -->
        <div class="rounded-2xl p-4 bg-[#242B39] border border-[#343E50] flex items-center gap-3.5 shadow-sm">
          <div class="w-11 h-11 rounded-xl bg-[#3985FF]/15 border border-[#3985FF]/30 flex items-center justify-center text-[#3985FF] shrink-0">
            ${ICONS.analytics}
          </div>
          <div class="min-w-0">
            <div class="text-[11px] font-medium text-[#A5AFBF]">Total Queries</div>
            <div class="text-sm font-bold text-white mt-0.5">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]/60">—</div>
          </div>
        </div>

        <!-- Blocked Queries (Emerald) -->
        <div class="rounded-2xl p-4 bg-[#242B39] border border-[#343E50] flex items-center gap-3.5 shadow-sm">
          <div class="w-11 h-11 rounded-xl bg-[#20C982]/15 border border-[#20C982]/30 flex items-center justify-center text-[#20C982] shrink-0">
            ${ICONS.security}
          </div>
          <div class="min-w-0">
            <div class="text-[11px] font-medium text-[#A5AFBF]">Blocked Queries</div>
            <div class="text-sm font-bold text-white mt-0.5">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]/60">—</div>
          </div>
        </div>

        <!-- Allowed Queries (Indigo/Purple) -->
        <div class="rounded-2xl p-4 bg-[#242B39] border border-[#343E50] flex items-center gap-3.5 shadow-sm">
          <div class="w-11 h-11 rounded-xl bg-[#795CFF]/15 border border-[#795CFF]/30 flex items-center justify-center text-[#795CFF] shrink-0">
            ${ICONS.allowlist}
          </div>
          <div class="min-w-0">
            <div class="text-[11px] font-medium text-[#A5AFBF]">Allowed Queries</div>
            <div class="text-sm font-bold text-white mt-0.5">Unavailable</div>
            <div class="text-[10px] font-mono text-[#A5AFBF]/60">—</div>
          </div>
        </div>

        <!-- DNS Status (Cyan) -->
        <div class="rounded-2xl p-4 bg-[#242B39] border border-[#343E50] flex items-center gap-3.5 shadow-sm">
          <div class="w-11 h-11 rounded-xl bg-[#16B8D4]/15 border border-[#16B8D4]/30 flex items-center justify-center text-[#16B8D4] shrink-0">
            ${ICONS.globe}
          </div>
          <div class="min-w-0">
            <div class="text-[11px] font-medium text-[#A5AFBF]">DNS Status</div>
            <div class="text-sm font-bold text-white mt-0.5">${isConn ? 'Active' : 'Not Connected'}</div>
            <div class="flex items-center gap-1 text-[10px] font-mono ${isConn ? 'text-[#20C982]' : 'text-[#ED727C]'}">
              <span class="w-1.5 h-1.5 rounded-full ${isConn ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
              <span>${isConn ? 'Operational' : 'No queries routed'}</span>
            </div>
          </div>
        </div>

      </div>

      <!-- MIDDLE ROW: Query Activity Telemetry & Security Status -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        <!-- Query Activity (Wide Left Card) -->
        <div class="lg:col-span-8 rounded-2xl p-5 bg-[#242B39] border border-[#343E50] space-y-4 shadow-sm flex flex-col justify-between">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-[#3985FF]">${ICONS.analytics}</span>
              <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Query Activity</h3>
            </div>
            
            <div class="flex items-center gap-1 bg-[#171B25] p-1 rounded-xl border border-[#343E50] text-[10px] font-mono">
              <button data-dns-tf="24h" class="px-2 py-1 rounded-lg ${st.timeframe === '24h' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">Last 24 Hours</button>
              <button data-dns-tf="7d" class="px-2 py-1 rounded-lg ${st.timeframe === '7d' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">7 Days</button>
              <button data-dns-tf="30d" class="px-2 py-1 rounded-lg ${st.timeframe === '30d' ? 'bg-[#3985FF] text-white' : 'text-[#A5AFBF] hover:text-white'}">30 Days</button>
            </div>
          </div>

          <!-- Empty Telemetry Graphic (Truthful Zero Mock Data) -->
          <div class="h-48 rounded-xl bg-[#171B25]/60 border border-dashed border-[#343E50] flex flex-col items-center justify-center p-6 text-center space-y-3 relative overflow-hidden">
            <div class="w-12 h-12 rounded-2xl bg-[#242B39] border border-[#343E50] flex items-center justify-center text-[#A5AFBF] shadow-inner">
              <svg class="w-6 h-6 text-[#3985FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
            </div>
            <div class="space-y-1">
              <p class="text-xs font-semibold text-[#F1F3F7]">No telemetry recorded · Awaiting backend integration</p>
              <p class="text-[11px] text-[#A5AFBF]">Telemetry and query volume charts will render once real NextDNS API logs arrive.</p>
            </div>
          </div>

          <div class="flex items-center justify-between text-[11px] font-mono text-[#A5AFBF] pt-1">
            <span>Query Resolution Engine</span>
            <span>DoH / DoT Standard</span>
          </div>
        </div>

        <!-- Security Status (Right Card) -->
        <div class="lg:col-span-4 rounded-2xl p-5 bg-[#242B39] border border-[#343E50] flex flex-col justify-between shadow-sm space-y-4">
          <div class="flex items-center justify-between pb-1 border-b border-[#343E50]/60">
            <div class="flex items-center gap-2">
              <span class="text-[#20C982]">${ICONS.security}</span>
              <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Security Status</h3>
            </div>
            <button data-dns-nav="security" class="text-[11px] font-medium text-[#3985FF] hover:underline flex items-center gap-1">
              <span>View Details</span>
              <span>→</span>
            </button>
          </div>

          <!-- Circular Gauge / Status Representation -->
          <div class="flex items-center gap-4 py-1">
            <div class="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg class="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="40" fill="none" stroke="#171B25" stroke-width="8"/>
                <circle cx="50" cy="50" r="40" fill="none" stroke="#20C982" stroke-width="8" stroke-dasharray="251.2" stroke-dashoffset="62.8" stroke-linecap="round"/>
              </svg>
              <div class="absolute inset-0 flex items-center justify-center text-[#20C982]">
                <div class="w-8 h-8 rounded-full bg-[#20C982]/15 flex items-center justify-center">
                  ${ICONS.security}
                </div>
              </div>
            </div>

            <!-- Features checklist -->
            <div class="space-y-1.5 text-xs">
              <div class="flex items-center gap-2 text-[#A5AFBF]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#A5AFBF]"></span>
                <span>Threat Intelligence</span>
              </div>
              <div class="flex items-center gap-2 text-[#A5AFBF]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#A5AFBF]"></span>
                <span>Google Safe Browsing</span>
              </div>
              <div class="flex items-center gap-2 text-[#A5AFBF]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#A5AFBF]"></span>
                <span>Cryptojacking</span>
              </div>
              <div class="flex items-center gap-2 text-[#A5AFBF]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#A5AFBF]"></span>
                <span>DNSSEC</span>
              </div>
              <div class="text-[10px] text-[#3985FF] font-medium pt-0.5">+10 more features</div>
            </div>
          </div>

          <!-- Bottom Pill indicating Not Loaded state -->
          <div class="p-2 rounded-xl bg-[#171B25] border border-[#343E50] text-center text-[10px] font-mono text-[#A5AFBF]">
            ⓘ Profile settings not loaded · Backend required
          </div>
        </div>

      </div>

      <!-- BOTTOM ROW: Quick Access & Enterprise Protection Banner -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        <!-- Quick Access (Left Cards) -->
        <div class="lg:col-span-6 rounded-2xl p-5 bg-[#242B39] border border-[#343E50] space-y-3 shadow-sm">
          <div class="flex items-center gap-2">
            <span class="text-[#3985FF]">${ICONS.bolt}</span>
            <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Quick Access</h3>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            
            <button data-dns-nav="settings" class="p-3 rounded-xl bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] flex flex-col items-center text-center gap-2 transition-all">
              <div class="w-9 h-9 rounded-lg bg-[#3985FF]/15 text-[#3985FF] flex items-center justify-center">
                ${ICONS.settings}
              </div>
              <span class="text-[11px] font-medium text-[#F1F3F7]">Settings</span>
            </button>

            <button data-dns-nav="security" class="p-3 rounded-xl bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] flex flex-col items-center text-center gap-2 transition-all">
              <div class="w-9 h-9 rounded-lg bg-[#20C982]/15 text-[#20C982] flex items-center justify-center">
                ${ICONS.security}
              </div>
              <span class="text-[11px] font-medium text-[#F1F3F7]">Security</span>
            </button>

            <button data-dns-nav="parental" class="p-3 rounded-xl bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] flex flex-col items-center text-center gap-2 transition-all">
              <div class="w-9 h-9 rounded-lg bg-[#795CFF]/15 text-[#795CFF] flex items-center justify-center">
                ${ICONS.parental}
              </div>
              <span class="text-[11px] font-medium text-[#F1F3F7]">Parental</span>
            </button>

            <button data-dns-nav="analytics" class="p-3 rounded-xl bg-[#171B25] hover:bg-[#2B3343] border border-[#343E50] flex flex-col items-center text-center gap-2 transition-all">
              <div class="w-9 h-9 rounded-lg bg-[#F2AD45]/15 text-[#F2AD45] flex items-center justify-center">
                ${ICONS.analytics}
              </div>
              <span class="text-[11px] font-medium text-[#F1F3F7]">Analytics</span>
            </button>

          </div>
        </div>

        <!-- Enterprise-Grade DNS Protection Banner -->
        <div class="lg:col-span-6 rounded-2xl p-5 bg-gradient-to-r from-[#242B39] via-[#1C2230] to-[#2B3343] border border-[#343E50] flex items-center justify-between gap-4 shadow-sm relative overflow-hidden">
          <div class="flex items-center gap-4 min-w-0 relative z-10">
            <div class="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#3985FF] to-[#795CFF] flex items-center justify-center text-white shrink-0 shadow-lg">
              ${ICONS.privacy}
            </div>
            <div class="min-w-0 space-y-1">
              <h4 class="text-sm font-bold text-white">Enterprise-Grade DNS Protection</h4>
              <p class="text-xs text-[#A5AFBF] leading-relaxed">Block ads, prevent trackers, and keep your entire local subnet safe online.</p>
            </div>
          </div>
          
          <button data-dns-action="learn_more" class="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[#3985FF] hover:bg-blue-600 shrink-0 shadow-sm transition-colors relative z-10">
            Learn More →
          </button>
        </div>

      </div>
    `;
  }

  /**
   * 2. CONFIGURATIONS MODULE
   */
  function renderConfigurationsModule(st) {
    const acc = st.accounts[st.activeAccount];

    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Configurations & Profiles</h2>
            <p class="text-xs text-[#A5AFBF]">Assign and inspect NextDNS profiles for ${acc.name}.</p>
          </div>
          <button data-dns-action="new_profile" class="px-3.5 py-2 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
            + New Profile
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Active Router Slot Configuration -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-4">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono text-[#16B8D4] uppercase">${acc.name} Assignment</span>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#171B25] text-[#A5AFBF] border border-[#343E50]">Slot: ${acc.slot}</span>
            </div>

            <div class="p-4 rounded-xl bg-[#171B25] border border-[#343E50] space-y-2 text-xs">
              <div class="flex justify-between py-1 border-b border-[#343E50]/50">
                <span class="text-[#A5AFBF]">Profile ID</span>
                <span class="font-mono text-white">Not loaded</span>
              </div>
              <div class="flex justify-between py-1 border-b border-[#343E50]/50">
                <span class="text-[#A5AFBF]">Profile Name</span>
                <span class="font-mono text-white">No profile loaded</span>
              </div>
              <div class="flex justify-between py-1 border-b border-[#343E50]/50">
                <span class="text-[#A5AFBF]">Connection Endpoint</span>
                <span class="font-mono text-[#ED727C]">Not connected</span>
              </div>
              <div class="flex justify-between py-1">
                <span class="text-[#A5AFBF]">Associated Hardware</span>
                <span class="font-mono text-[#A5AFBF]">${acc.description}</span>
              </div>
            </div>

            <div class="flex gap-2">
              <button data-dns-action="change_profile" class="flex-1 py-2 rounded-xl text-xs font-medium bg-[#171B25] hover:bg-[#2B3343] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
                Change Profile
              </button>
              <button data-dns-action="sync_profile" class="flex-1 py-2 rounded-xl text-xs font-medium bg-[#171B25] hover:bg-[#2B3343] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
                Sync Credentials
              </button>
            </div>
          </div>

          <!-- Profile Management Guidance Card -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-3 flex flex-col justify-between">
            <div class="space-y-2">
              <h3 class="text-sm font-bold text-white">Independent Profile Isolation</h3>
              <p class="text-xs text-[#A5AFBF] leading-relaxed">
                Router 01 and Router 02 operate under separate cryptographic configuration profiles. Policies, blocklists, and rewrites applied to one router will never bleed into or affect the other.
              </p>
            </div>

            <div class="p-3.5 rounded-xl bg-[#171B25] border border-dashed border-[#343E50] text-xs text-[#A5AFBF] space-y-1">
              <div class="font-semibold text-[#F1F3F7]">Awaiting Backend Integration</div>
              <p>Profile generation, synchronization tokens, and live NextDNS profile switching require authenticated server endpoints.</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 3. SECURITY MODULE
   */
  function renderSecurityModule(st) {
    const filter = st.securityFilter;
    const items = SECURITY_CONTROLS_CATALOG.filter(c => filter === 'all' || c.category.toLowerCase() === filter.toLowerCase());

    return `
      <div class="space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Security & Threat Interception</h2>
            <p class="text-xs text-[#A5AFBF]">Cryptographic validation, phishing protection, and threat feed rules.</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-mono text-[#A5AFBF]">State:</span>
            <span class="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#171B25] text-amber-400 border border-[#343E50]">
              Not loaded / Backend required
            </span>
          </div>
        </div>

        <!-- Filter tabs -->
        <div class="flex flex-wrap gap-2 text-xs">
          <button data-dns-secfilter="all" class="px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === 'all' ? 'bg-[#3985FF] text-white' : 'bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]'}">All Features (14)</button>
          <button data-dns-secfilter="protection" class="px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === 'protection' ? 'bg-[#3985FF] text-white' : 'bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]'}">Protection</button>
          <button data-dns-secfilter="deception" class="px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === 'deception' ? 'bg-[#3985FF] text-white' : 'bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]'}">Deception & Phishing</button>
          <button data-dns-secfilter="integrity" class="px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === 'integrity' ? 'bg-[#3985FF] text-white' : 'bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]'}">Integrity & DNSSEC</button>
        </div>

        <!-- Security Cards Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          ${items.map(ctrl => `
            <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-3 shadow-sm hover:border-[#3985FF]/50 transition-colors">
              <div class="space-y-1.5 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-[#F1F3F7]">${ctrl.name}</span>
                  <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#171B25] text-[#16B8D4] border border-[#343E50]">${ctrl.category}</span>
                </div>
                <p class="text-[11px] text-[#A5AFBF] leading-relaxed">${ctrl.description}</p>
                <div class="text-[10px] font-mono text-[#A5AFBF]/70">Status: <span class="text-amber-400">Not loaded (Backend required)</span></div>
              </div>
              
              <!-- Disabled enterprise toggle -->
              <div class="shrink-0 pt-0.5">
                <button data-dns-action="toggle_security" data-ctrl="${ctrl.id}" class="w-10 h-5 rounded-full bg-[#171B25] border border-[#343E50] p-0.5 flex items-center cursor-not-allowed opacity-60" title="Backend integration required">
                  <span class="w-3.5 h-3.5 rounded-full bg-[#A5AFBF]"></span>
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  /**
   * 4. PRIVACY & BLOCKLISTS MODULE
   */
  function renderPrivacyModule(st) {
    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Privacy & Blocklists</h2>
            <p class="text-xs text-[#A5AFBF]">Block trackers, telemetry beacons, and analytical spyware.</p>
          </div>
          <button data-dns-action="add_blocklist" class="px-3.5 py-2 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
            + Add Blocklist
          </button>
        </div>

        <!-- Curated Blocklists Section -->
        <div class="space-y-3">
          <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Curated Community & Enterprise Blocklists</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${PRIVACY_LISTS_CATALOG.map(lst => `
              <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] flex items-start justify-between gap-3 shadow-sm">
                <div class="space-y-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold text-white">${lst.name}</span>
                    <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#171B25] text-[#20C982] border border-[#343E50]">${lst.entries}</span>
                  </div>
                  <p class="text-[11px] text-[#A5AFBF] leading-relaxed">${lst.description}</p>
                </div>
                <button data-dns-action="toggle_blocklist" data-list="${lst.id}" class="w-10 h-5 rounded-full bg-[#171B25] border border-[#343E50] p-0.5 flex items-center cursor-not-allowed opacity-60 shrink-0" title="Backend required">
                  <span class="w-3.5 h-3.5 rounded-full bg-[#A5AFBF]"></span>
                </button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Native Tracking Protection Section -->
        <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-4">
          <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Native OS Tracking Protection</h3>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            ${['Apple', 'Google', 'Samsung', 'Huawei'].map(brand => `
              <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] flex items-center justify-between">
                <span class="text-[#F1F3F7] font-medium">${brand}</span>
                <span class="text-[10px] font-mono text-amber-400">Not loaded</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 5. PARENTAL CONTROLS MODULE
   */
  function renderParentalModule(st) {
    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Parental Controls & Safe Browsing</h2>
            <p class="text-xs text-[#A5AFBF]">Restrict adult content, gaming networks, and time-restricted applications.</p>
          </div>
          <span class="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#171B25] text-amber-400 border border-[#343E50]">
            Backend required
          </span>
        </div>

        <!-- Content Categories -->
        <div class="space-y-3">
          <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Content Categories</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            ${PARENTAL_CATEGORIES_CATALOG.map(cat => `
              <div class="p-3.5 rounded-xl bg-[#242B39] border border-[#343E50] flex flex-col justify-between space-y-3 shadow-sm">
                <div>
                  <div class="text-xs font-semibold text-white">${cat.name}</div>
                  <p class="text-[10px] text-[#A5AFBF] mt-1">${cat.description}</p>
                </div>
                <div class="flex items-center justify-between pt-2 border-t border-[#343E50]/50 text-[10px] font-mono">
                  <span class="text-amber-400">Not loaded</span>
                  <button data-dns-action="toggle_parental" class="text-[#3985FF] hover:underline cursor-pointer">Configure</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Application Specific Blocking Catalog -->
        <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold text-[#F1F3F7] uppercase tracking-wider">Block Specific Services & Social Apps</h3>
            <span class="text-[10px] font-mono text-[#A5AFBF]">${APPS_CATALOG.length} verified app profiles</span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            ${APPS_CATALOG.map(app => `
              <div class="p-2.5 rounded-xl bg-[#171B25] border border-[#343E50] flex flex-col justify-between space-y-2">
                <div class="min-w-0">
                  <div class="text-xs font-medium text-white truncate">${app.name}</div>
                  <div class="text-[9px] font-mono text-[#A5AFBF] truncate">${app.category}</div>
                </div>
                <button data-dns-action="toggle_app" data-app="${app.id}" class="w-full py-1 text-[10px] font-medium rounded bg-[#242B39] text-[#A5AFBF] hover:text-white border border-[#343E50]">
                  Block
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 6 & 7. DENYLIST / ALLOWLIST MODULES
   */
  function renderListModule(st, type) {
    const isDeny = type === 'denylist';
    const title = isDeny ? 'Denylist' : 'Allowlist';
    const accentColor = isDeny ? 'text-[#ED727C]' : 'text-[#20C982]';

    return `
      <div class="space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">${title}</h2>
            <p class="text-xs text-[#A5AFBF]">${isDeny ? 'Explicitly block target domains across all network devices.' : 'Grant permanent bypass exceptions for trusted hostnames.'}</p>
          </div>
          <div class="flex items-center gap-2">
            <button data-dns-action="import_list" class="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#242B39] hover:bg-[#2B3343] text-[#A5AFBF] hover:text-white border border-[#343E50] transition-colors">
              Import
            </button>
            <button data-dns-action="add_domain" class="px-3.5 py-1.5 rounded-xl text-xs font-medium text-white ${isConnButtonClass(isDeny)} transition-colors">
              + Add Domain
            </button>
          </div>
        </div>

        <!-- Search Bar -->
        <div class="flex items-center gap-3">
          <div class="relative flex-1 max-w-md">
            <input type="text" id="dns-list-search" placeholder="Search rules or domain..." class="w-full bg-[#242B39] text-xs text-white placeholder-[#A5AFBF] px-3.5 py-2 rounded-xl border border-[#343E50] focus:outline-none focus:border-[#3985FF] font-mono">
          </div>
          <span class="text-xs font-mono text-[#A5AFBF]">0 entries configured</span>
        </div>

        <!-- Truthful Empty State (Zero Mock Data) -->
        <div class="py-16 text-center rounded-2xl border border-dashed border-[#343E50] bg-[#242B39]/40 space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-[#171B25] border border-[#343E50] flex items-center justify-center ${accentColor} shadow-inner">
            ${isDeny ? ICONS.denylist : ICONS.allowlist}
          </div>
          <div class="space-y-1">
            <h3 class="text-xs font-bold font-mono text-white uppercase">${isDeny ? 'NO BLOCKED DOMAINS YET' : 'NO ALLOWED DOMAINS YET'}</h3>
            <p class="text-xs text-[#A5AFBF] max-w-sm mx-auto">
              ${isDeny ? 'No explicit block rules have been registered on this NextDNS profile.' : 'No exceptions have been added to override active blocklists.'}
            </p>
          </div>
          <button data-dns-action="add_domain" class="mt-2 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
            Add rule (Backend required)
          </button>
        </div>
      </div>
    `;
  }

  function isConnButtonClass(isDeny) {
    return isDeny ? 'bg-[#ED727C] hover:bg-rose-600' : 'bg-[#20C982] hover:bg-emerald-600';
  }

  /**
   * 8. ANALYTICS MODULE
   */
  function renderAnalyticsModule(st) {
    return `
      <div class="space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">DNS Analytics & Telemetry</h2>
            <p class="text-xs text-[#A5AFBF]">Aggregate telemetry, protocol distribution, and query patterns.</p>
          </div>
          <div class="flex items-center gap-1.5 bg-[#242B39] p-1 rounded-xl border border-[#343E50] text-xs font-mono">
            <button class="px-2.5 py-1 rounded-lg bg-[#3985FF] text-white">Last 24 Hours</button>
            <button class="px-2.5 py-1 rounded-lg text-[#A5AFBF] hover:text-white">7 Days</button>
            <button class="px-2.5 py-1 rounded-lg text-[#A5AFBF] hover:text-white">30 Days</button>
          </div>
        </div>

        <!-- 3 Analytic Summary Cards with Honest Empty Values -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <div class="text-[11px] font-mono text-[#A5AFBF]">TOTAL RECORDED QUERIES</div>
            <div class="text-xl font-bold text-white">Unavailable</div>
            <div class="text-[10px] text-[#A5AFBF]/70">—</div>
          </div>
          <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <div class="text-[11px] font-mono text-[#A5AFBF]">INTERCEPTED THREATS</div>
            <div class="text-xl font-bold text-white">Unavailable</div>
            <div class="text-[10px] text-[#A5AFBF]/70">—</div>
          </div>
          <div class="p-4 rounded-xl bg-[#242B39] border border-[#343E50] space-y-1">
            <div class="text-[11px] font-mono text-[#A5AFBF]">PROTECTION EFFICIENCY</div>
            <div class="text-xl font-bold text-white">Unavailable</div>
            <div class="text-[10px] text-[#A5AFBF]/70">—</div>
          </div>
        </div>

        <!-- Honest Empty State -->
        <div class="py-20 text-center rounded-2xl border border-dashed border-[#343E50] bg-[#242B39]/40 space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-[#171B25] border border-[#343E50] flex items-center justify-center text-[#795CFF] shadow-inner">
            ${ICONS.analytics}
          </div>
          <div class="space-y-1">
            <h3 class="text-xs font-bold font-mono text-white uppercase">NO ANALYTICS DATA AVAILABLE</h3>
            <p class="text-xs text-[#A5AFBF] max-w-md mx-auto">
              Real-time graphs, top domain destination reports, and protocol breakdowns will appear once the official NextDNS analytics backend is connected.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 9. LIVE LOGS MODULE
   */
  function renderLogsModule(st) {
    return `
      <div class="space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Live Query Stream</h2>
            <p class="text-xs text-[#A5AFBF]">Inspect real-time incoming and outgoing DNS resolutions.</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ED727C]/15 text-[#ED727C] border border-[#ED727C]/30 text-xs font-mono">
              <span class="w-1.5 h-1.5 rounded-full bg-[#ED727C]"></span>
              <span>Live stream disconnected</span>
            </span>
            <button data-dns-action="download_logs" class="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#242B39] hover:bg-[#2B3343] text-[#A5AFBF] hover:text-white border border-[#343E50]">
              Download
            </button>
            <button data-dns-action="clear_logs" class="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#242B39] hover:bg-[#2B3343] text-[#ED727C] border border-[#343E50]">
              Clear
            </button>
          </div>
        </div>

        <!-- Log Controls & Filters -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <input type="text" placeholder="Filter domain, IP or device…" class="bg-[#242B39] text-xs text-white placeholder-[#A5AFBF] px-3.5 py-1.5 rounded-xl border border-[#343E50] focus:outline-none focus:border-[#3985FF] font-mono w-60">
            <button class="px-2.5 py-1.5 rounded-xl bg-[#242B39] text-xs font-mono text-[#A5AFBF] border border-[#343E50]">All Queries</button>
            <button class="px-2.5 py-1.5 rounded-xl bg-[#242B39] text-xs font-mono text-[#ED727C] border border-[#343E50]">Blocked</button>
            <button class="px-2.5 py-1.5 rounded-xl bg-[#242B39] text-xs font-mono text-[#20C982] border border-[#343E50]">Allowed</button>
          </div>
          <span class="text-xs font-mono text-[#A5AFBF]">Buffer: 0 events</span>
        </div>

        <!-- Log Table Empty State -->
        <div class="rounded-2xl border border-[#343E50] bg-[#242B39] overflow-hidden">
          <div class="grid grid-cols-12 px-4 py-2.5 bg-[#171B25] border-b border-[#343E50] text-[10px] font-mono text-[#A5AFBF] uppercase tracking-wider">
            <span class="col-span-2">Timestamp</span>
            <span class="col-span-4">Domain</span>
            <span class="col-span-2">Device / Client</span>
            <span class="col-span-2">Protocol</span>
            <span class="col-span-2 text-right">Status</span>
          </div>

          <div class="py-20 text-center space-y-2">
            <div class="text-xs font-mono font-semibold text-white uppercase">NO LOGS AVAILABLE</div>
            <p class="text-xs text-[#A5AFBF]">Connect NextDNS streaming endpoint to view live DNS inspections.</p>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 10. DNS REWRITES MODULE
   */
  function renderRewritesModule(st) {
    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">DNS Rewrites</h2>
            <p class="text-xs text-[#A5AFBF]">Map local hostnames to designated internal or external IP addresses (A / AAAA).</p>
          </div>
          <button data-dns-action="add_rewrite" class="px-3.5 py-2 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
            + New Rewrite
          </button>
        </div>

        <div class="py-16 text-center rounded-2xl border border-dashed border-[#343E50] bg-[#242B39]/40 space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl bg-[#171B25] border border-[#343E50] flex items-center justify-center text-[#16B8D4] shadow-inner">
            ${ICONS.rewrites}
          </div>
          <div class="space-y-1">
            <h3 class="text-xs font-bold font-mono text-white uppercase">NO DNS REWRITES CONFIGURED YET</h3>
            <p class="text-xs text-[#A5AFBF] max-w-md mx-auto">
              Custom A and AAAA host rewrites permit split-horizon DNS routing without touching physical router configuration files.
            </p>
          </div>
          <button data-dns-action="add_rewrite" class="mt-2 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white bg-[#3985FF] hover:bg-blue-600 transition-colors">
            Add rule (Backend required)
          </button>
        </div>
      </div>
    `;
  }

  /**
   * 11. SETTINGS & SETUP MODULE
   */
  function renderSettingsModule(st) {
    const acc = st.accounts[st.activeAccount];

    return `
      <div class="space-y-5">
        <div class="pb-3 border-b border-[#343E50]">
          <h2 class="text-base font-bold text-white">Settings & Router Deployment</h2>
          <p class="text-xs text-[#A5AFBF]">Hardware DNS setup guidelines and protocol configurations for ${acc.name}.</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          <!-- Router Setup Endpoints Card -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-3">
            <h3 class="text-xs font-bold text-white uppercase tracking-wider">Secure DNS Endpoints</h3>
            
            <div class="space-y-2 text-xs">
              <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] space-y-1">
                <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-HTTPS (DoH)</span>
                <div class="font-mono text-white text-[11px] truncate">https://dns.nextdns.io/&lt;profile-id-awaiting-backend&gt;</div>
              </div>

              <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] space-y-1">
                <span class="text-[10px] font-mono text-[#16B8D4]">DNS-OVER-TLS (DoT)</span>
                <div class="font-mono text-white text-[11px] truncate">&lt;profile-id-awaiting-backend&gt;.dns.nextdns.io</div>
              </div>

              <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] space-y-1">
                <span class="text-[10px] font-mono text-[#16B8D4]">IPV4 ENDPOINTS</span>
                <div class="font-mono text-[#A5AFBF] text-[11px]">Primary & Secondary: Awaiting backend assignment</div>
              </div>
            </div>
          </div>

          <!-- Feature Flags & Performance -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-3">
            <h3 class="text-xs font-bold text-white uppercase tracking-wider">Performance & Optimization</h3>
            
            <div class="space-y-2 text-xs">
              ${[
                { name: 'EDNS Client Subnet (ECS)', desc: 'Forward client subnet to authoritative nameservers for geo-routing.' },
                { name: 'Cache Boost', desc: 'Boost TTL of DNS records to lower latency on repetitive lookups.' },
                { name: 'CNAME Flattening', desc: 'Accelerate nested alias resolution at the resolver level.' },
                { name: 'Web3 & Handshake Domains', desc: 'Enable decentralized alternative top-level domain resolutions.' }
              ].map(item => `
                <div class="p-3 rounded-xl bg-[#171B25] border border-[#343E50] flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="font-medium text-white">${item.name}</div>
                    <div class="text-[10px] text-[#A5AFBF]">${item.desc}</div>
                  </div>
                  <span class="text-[10px] font-mono text-amber-400 shrink-0">Not loaded</span>
                </div>
              `).join('')}
            </div>
          </div>

        </div>
      </div>
    `;
  }

  /**
   * COMBINED OVERVIEW (Cross-Account Comparison)
   */
  function renderCombinedOverview(st) {
    const r1 = st.accounts.router_01;
    const r2 = st.accounts.router_02;

    return `
      <div class="space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-[#343E50]">
          <div>
            <h2 class="text-base font-bold text-white">Combined Gateway Overview</h2>
            <p class="text-xs text-[#A5AFBF]">Comparative inspection of Router 01 and Router 02 without merging data boundaries.</p>
          </div>
          <button data-dns-acc="router_01" class="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#3985FF] text-white hover:bg-blue-600 transition-colors">
            Back to Router 01
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <!-- Router 01 Status Card -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-4">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full ${r1.connectionStatus === 'connected' ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
                <h3 class="text-sm font-bold text-white">Router 01 (Primary)</h3>
              </div>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#171B25] text-[#20C982] border border-[#343E50]">Connected</span>
            </div>

            <div class="p-3.5 rounded-xl bg-[#171B25] border border-[#343E50] space-y-2 text-xs">
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Total Queries</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Blocked Threats</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Active Profile</span><span class="font-mono text-white">No profile loaded</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Security Status</span><span class="font-mono text-amber-400">Not loaded</span></div>
            </div>

            <button data-dns-acc="router_01" class="w-full py-2 rounded-xl text-xs font-medium bg-[#171B25] hover:bg-[#2B3343] text-[#3985FF] border border-[#343E50] transition-colors">
              Manage Router 01 Dedicated Panel →
            </button>
          </div>

          <!-- Router 02 Status Card -->
          <div class="p-5 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-4">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full ${r2.connectionStatus === 'connected' ? 'bg-[#20C982]' : 'bg-[#ED727C]'}"></span>
                <h3 class="text-sm font-bold text-white">Router 02 (Secondary)</h3>
              </div>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#171B25] text-[#ED727C] border border-[#343E50]">Not connected</span>
            </div>

            <div class="p-3.5 rounded-xl bg-[#171B25] border border-[#343E50] space-y-2 text-xs">
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Total Queries</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Blocked Threats</span><span class="font-mono text-white">Unavailable</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Active Profile</span><span class="font-mono text-white">No profile loaded</span></div>
              <div class="flex justify-between"><span class="text-[#A5AFBF]">Security Status</span><span class="font-mono text-amber-400">Not loaded</span></div>
            </div>

            <button data-dns-acc="router_02" class="w-full py-2 rounded-xl text-xs font-medium bg-[#171B25] hover:bg-[#2B3343] text-[#3985FF] border border-[#343E50] transition-colors">
              Manage Router 02 Dedicated Panel →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents() {
    // Navigation module switches
    hostElement.querySelectorAll('[data-dns-nav]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.dnsNav;
        state.setActiveModule(target);
      };
    });

    // Account switcher buttons
    hostElement.querySelectorAll('[data-dns-acc]').forEach(btn => {
      btn.onclick = () => {
        const acc = btn.dataset.dnsAcc;
        state.setActiveAccount(acc);
      };
    });

    // Timeframe selector
    hostElement.querySelectorAll('[data-dns-tf]').forEach(btn => {
      btn.onclick = () => {
        state.setTimeframe(btn.dataset.dnsTf);
      };
    });

    // Security category filters
    hostElement.querySelectorAll('[data-dns-secfilter]').forEach(btn => {
      btn.onclick = () => {
        state.setSecurityFilter(btn.dataset.dnsSecfilter);
      };
    });

    // Actions triggering backend required dialog
    hostElement.querySelectorAll('[data-dns-action]').forEach(btn => {
      btn.onclick = () => {
        const act = btn.dataset.dnsAction;
        const formatted = act.replace(/_/g, ' ').toUpperCase();
        showBackendRequiredDialog(formatted);
      };
    });

    // List search filter
    const listSearch = hostElement.querySelector('#dns-list-search');
    if (listSearch) {
      listSearch.oninput = (e) => {
        state.setSearchQuery(e.target.value);
      };
    }
  }

  const unsubscribe = state.subscribe(render);
  render();

  return () => {
    unsubscribe();
  };
}
