#!/usr/bin/env node
'use strict';
// Offline test of live.html's tick(): runs the page's own inline script, unchanged,
// against a stand-in document and a stand-in fetch. No network is used.
// Real counterpart: the same script in a browser against the RPC hosts named in
// live.html (H) and the watchlist on raw.githubusercontent.com; this test only
// proves how the page reports what those hosts answer.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const PAGE = path.join(__dirname, '..', 'live.html');
const html = fs.readFileSync(PAGE, 'utf8');
const SCRIPT = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');

const word = (n) => BigInt(n).toString(16).padStart(64, '0');
// getUserAccountData words: collateral, debt, available, liquidation threshold, ltv, health factor.
// collateral 101, debt 100, threshold 10000 → health 1.01 (inside 1.02, so "hot").
const HOT = '0x' + [101, 100, 0, 10000, 0, 0].map(word).join('');

function addr(i) { return '0x' + (i + 1).toString(16).padStart(40, '0'); }

function el() {
  const e = { textContent: '', innerHTML: '', style: {}, children: [], className: '' };
  e.prepend = (c) => e.children.unshift(c);
  e.appendChild = (c) => e.children.push(c);
  Object.defineProperty(e, 'lastChild', { get: () => ({ remove: () => e.children.pop() }) });
  return e;
}

/**
 * Run live.html once with a fake fetch.
 * @param {number} watched how many accounts the watchlist holds
 * @param {(host: string, batch: object[], index: number) => any} batchAnswer what a host answers to the
 *   index-th batch call it gets: return an array, a non-array, or throw.
 */
async function runPage(watched, batchAnswer) {
  const nodes = {};
  const document = {
    querySelector: (s) => (nodes[s] = nodes[s] || el()),
    createElement: () => el(),
  };
  let batches = 0;
  let pending = 0;
  async function fetch(url, opts) {
    pending++;
    try {
      if (!opts) {
        const list = { accounts: Array.from({ length: watched }, (_, i) => ({ address: addr(i) })) };
        return { json: async () => list };
      }
      const body = JSON.parse(opts.body);
      let answer;
      if (Array.isArray(body)) {
        answer = batchAnswer(url, body, batches++);
      } else if (body.method === 'eth_blockNumber') answer = { result: '0x10' };
      else if (body.method === 'eth_gasPrice') answer = { result: '0x3b9aca00' };
      else if (body.method === 'eth_getCode') answer = { result: '0x6000' };
      else if (body.method === 'eth_getBalance') answer = { result: '0x0' };
      else answer = { result: '0x' + word(0) };
      return { json: async () => answer };
    } finally {
      pending--;
    }
  }
  const ctx = vm.createContext({ document, fetch, setInterval: () => 0, console, BigInt, Promise });
  new vm.Script(SCRIPT, { filename: 'live.html' }).runInContext(ctx);
  // The page calls tick() itself on load; wait until it has written its summary line.
  for (let i = 0; i < 2000 && !(nodes['#tick'] && nodes['#tick'].children.length) && !/FAILED/.test((nodes['#list'] || {}).innerHTML || ''); i++) {
    await new Promise((r) => setImmediate(r));
  }
  assert.equal(pending, 0, 'tick() finished');
  return { hot: String(nodes['#s1'].textContent), list: nodes['#list'].innerHTML, batches };
}

const ok = (b) => b.map((c) => ({ jsonrpc: '2.0', id: c.id, result: HOT }));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('every batch answers: 45 hot, no FAILED note', async () => {
  const r = await runPage(45, (_h, b) => ok(b));
  assert.equal(r.hot, '45');
  assert.doesNotMatch(r.list, /FAILED/);
});

test('45 watched, the second batch throws on every host: the page shows "5 reads FAILED"', async () => {
  const r = await runPage(45, (_h, b) => { if (b.length === 5) throw new Error('host down'); return ok(b); });
  assert.equal(r.hot, '40');
  assert.match(r.list, /\b5 reads FAILED\b/);
});

test('the second batch is not a list on every host: 5 reads FAILED', async () => {
  const r = await runPage(45, (_h, b) => (b.length === 5 ? { error: { message: 'batch too large' } } : ok(b)));
  assert.match(r.list, /\b5 reads FAILED\b/);
});

test('an answer leaves out 3 ids: 3 reads FAILED', async () => {
  const r = await runPage(45, (_h, b) => ok(b).filter((x) => ![2, 3, 4].includes(x.id)));
  assert.equal(r.hot, '42');
  assert.match(r.list, /\b3 reads FAILED\b/);
});

test('the first host throws for a batch, the next host answers: nothing FAILED', async () => {
  const first = /publicnode/;
  const r = await runPage(45, (h, b) => { if (first.test(h) && b.length === 5) throw new Error('host down'); return ok(b); });
  assert.equal(r.hot, '45');
  assert.doesNotMatch(r.list, /FAILED/);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ' — ' + e.message); }
  }
  console.log('\n' + (failed ? 'FAILED: ' + failed + ' of ' + tests.length + ' tests' : 'PASS: ' + tests.length + ' tests'));
  process.exit(failed ? 1 : 0);
})();
