import test from "node:test"; import assert from "node:assert/strict";
import { extractDomains, rootDomain, MAX_BULK } from "../public/assets/monitor/domains.js";
test("extractDomains picks domains out of messy text", () => {
  const r = extractDomains("terabox.com\nhttps://www.1024terabox.com/s/abc, *.Mirrobox.com ; nephobox.com:8080/x\n- freeterabox.com\n(garena.com)\n1.2.3.4\nhello world\nterabox.com");
  assert.deepEqual(r.domains, ["terabox.com", "1024terabox.com", "mirrobox.com", "nephobox.com", "freeterabox.com", "garena.com"]);
  assert.equal(r.duplicates, 1); assert.equal(r.truncated, false);
});
test("extractDomains rejects junk and is capped", () => {
  assert.deepEqual(extractDomains("").domains, []); assert.deepEqual(extractDomains(null).domains, []);
  assert.deepEqual(extractDomains("localhost e.g 999.999.999.999 a_b.com").domains, []);
  const big = extractDomains(Array.from({ length: MAX_BULK + 50 }, (_, i) => `d${i}.example.com`).join("\n"));
  assert.equal(big.domains.length, MAX_BULK); assert.equal(big.truncated, true);
});
test("rootDomain", () => {
  const t = { "a.b.example.com": "example.com", "www.bbc.co.uk": "bbc.co.uk", "x.com.bd": "x.com.bd", "ff.garena.com": "garena.com", "example.com": "example.com", "1.2.3.4": "1.2.3.4", "localhost": "localhost", "freefiremobile-a.akamaihd.net": "akamaihd.net" };
  for (const [k, v] of Object.entries(t)) assert.equal(rootDomain(k), v, k);
});
