# NextDNS Control Center: setup

The Worker talks to NextDNS for two independent accounts (Router 01 and Router 02). Code: `src/nextdns.ts`, rules: `src/dnspolicy.js`, UI: `public/assets/dns/control-center.js`.

## Required Worker settings

| Name | Kind | Meaning |
|---|---|---|
| `NEXTDNS_API_KEY_R1` | Secret | API key of the Router 01 NextDNS account |
| `NEXTDNS_PROFILE_R1` | Variable or Secret | Profile (configuration) ID of Router 01, 4-16 letters/digits |
| `NEXTDNS_API_KEY_R2` | Secret | API key of the Router 02 NextDNS account |
| `NEXTDNS_PROFILE_R2` | Variable or Secret | Profile ID of Router 02 |

Set them in the Cloudflare dashboard (Worker > Settings > Variables and Secrets) or with `npx wrangler secret put <NAME>`. Never commit real values. `keep_vars` is on in `wrangler.jsonc`, so Git deploys do not remove dashboard-set variables.

A router whose key or ID is missing (or whose ID is malformed) reports `not_configured` and the other router keeps working.

## Check it works

Sign in, open the NextDNS tab. `GET /api/dns/status` (signed in) returns `{ router_01: { configured: true|false }, router_02: { ... } }`. If a router is configured but shows an authentication error, the API key is wrong or belongs to a different account than the profile ID.

## Notes

- API keys never reach the browser. Only a fixed allowlist of NextDNS operations is exposed, all behind the vault session, Origin and CSRF checks.
- Every change is written to the `dns_audit` table (migration `0010_dns_audit.sql`) with a hashed IP.
