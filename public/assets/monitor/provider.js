// Picks the provider. The Worker variable ROUTER_MONITOR_PROVIDER (mock | http) decides; the page reads it from /api/monitor/status.
// A new data source only needs to implement RouterMonitorProvider and UserDirectory (contracts.js) and be added here.
import { createHttp } from './http.js';
import { createMock } from './mock.js';

export const PROVIDERS = { mock: () => createMock(), http: (opt) => createHttp(opt) };

export async function createProvider({ csrf }) {
  const http = createHttp({ csrf }), status = await http.provider.getStatus();
  const make = Object.hasOwn(PROVIDERS, status.provider) ? PROVIDERS[status.provider] : PROVIDERS.mock;
  return { ...make({ csrf }), status };
}
