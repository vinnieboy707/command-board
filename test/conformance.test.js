#!/usr/bin/env node
// PURPOSE: Test file that checks conformance.test for command-board.
'use strict';
// Test wrapper for the command-board conformance check: fails when any rule is broken.
const assert = require('node:assert/strict');
const { runConformance, RULES } = require('../scripts/conformance.js');

function main() {
  const res = runConformance();
  let n = 0;
  const ok = (name) => { n++; console.log('ok   ' + name); };
  const lines = res.broken.map((b) => b.id + ': ' + b.title + ' — ' + b.why);
  assert.deepEqual(res.broken, [], 'broken rules:\n' + lines.join('\n'));
  ok('conformance check finds no broken rule');
  assert.equal(res.agentsRead, true, 'AGENTS.md must be read');
  ok('AGENTS.md rule sections are read');
  assert.ok(res.passed.length > 0, 'expected some passing rules');
  const seen = new Set([...res.passed, ...res.na, ...res.broken.map((b) => b.id)]);
  for (const id of Object.keys(RULES)) assert.ok(seen.has(id), 'rule not classified: ' + id);
  ok('every rule R01-R55 is classified (' + res.passed.length + ' passed, ' + res.na.length + ' not applicable)');
  console.log('\nPASS: ' + n + ' conformance tests');
}

try { main(); } catch (e) { console.error('FAIL ' + (e.message || e)); process.exit(1); }
