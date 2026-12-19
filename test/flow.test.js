#!/usr/bin/env node
'use strict';
// Offline test of flow.html: runs the page's own inline script, unchanged, against a
// stand-in document and checks the table it writes into #hot. A CSS width with no
// unit is ignored by the browser, so every gap bar width must end in %.
// Real counterpart: the same script in a browser, which draws the bars from these styles.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'flow.html'), 'utf8');
const SCRIPT = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');

const nodes = {};
const document = { getElementById: (id) => (nodes[id] = nodes[id] || { innerHTML: '' }) };
new vm.Script(SCRIPT, { filename: 'flow.html' }).runInContext(vm.createContext({ document, Math }));

let failed = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ' — ' + e.message); }
}

const table = nodes.hot ? nodes.hot.innerHTML : '';
const widths = [...table.matchAll(/class="bar"><i style="width:([^"]*)"/g)].map((m) => m[1]);
const rows = (table.match(/<tr>/g) || []).length - 1; // minus the header row

check('the script writes one gap bar per account row', () => {
  assert.ok(rows > 0, 'no account rows written into #hot');
  assert.equal(widths.length, rows);
});
check('every gap bar width ends in %', () => {
  const bad = widths.filter((w) => !/^\d+(\.\d+)?%$/.test(w));
  assert.deepEqual(bad, [], 'widths without a unit: ' + bad.slice(0, 3).join(', '));
});
check('every gap bar width is between 0% and 100%', () => {
  for (const w of widths) {
    const n = parseFloat(w);
    assert.ok(n >= 0 && n <= 100, w);
  }
});

console.log('\n' + (failed ? 'FAILED: ' + failed + ' of 3 tests' : 'PASS: 3 tests'));
process.exit(failed ? 1 : 0);
