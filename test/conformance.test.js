#!/usr/bin/env node
// PURPOSE: Test file that checks conformance.test for command-board.
'use strict';
// Test wrapper for the command-board conformance check: fails when any rule is broken.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runConformance, RULES } = require('../scripts/conformance.js');
const ROOT = path.join(__dirname, '..');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'command-board-conf-'));
  fs.cpSync(ROOT, dir, { recursive: true, filter: (src) => !/[\\/]\.git(?:[\\/]|$)/.test(src) });
  return dir;
}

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
  // Red cases: the complete rule and its proof must be able to fail.
  const dirA = fixture();
  try {
    const vp = path.join(dirA, 'docs/VOCABULARY.md');
    fs.writeFileSync(vp, fs.readFileSync(vp, 'utf8').replace('strict Python clean', 'the rest'));
    const r = runConformance(dirA);
    assert.ok(r.broken.some((b) => b.id === 'R52' && /complete: definition lost clause/.test(b.why)), 'a weakened complete definition must break R52');
    ok('complete is defined as a full check that exited 0');
  } finally { fs.rmSync(dirA, { recursive: true, force: true }); }
  const dirB = fixture();
  try {
    const vp = path.join(dirB, 'docs/VOCABULARY.md');
    fs.writeFileSync(vp, fs.readFileSync(vp, 'utf8').replace(/^## Term: complete[\s\S]*?(?=^## Term: |\s*$)/m, ''));
    const r = runConformance(dirB);
    assert.ok(r.broken.some((b) => b.id === 'R52' && /term "complete" is missing/.test(b.why)), 'a missing complete term must break R52');
  } finally { fs.rmSync(dirB, { recursive: true, force: true }); }
  const dirC = fixture();
  try {
    const rp = path.join(dirC, 'README.md');
    fs.writeFileSync(rp, fs.readFileSync(rp, 'utf8').replace(/^> \*\*Status[^\n]*$/m, '> **Status: complete.**'));
    const r = runConformance(dirC);
    assert.ok(r.broken.some((b) => b.id === 'R52' && /claims complete without exit 0 evidence/.test(b.why)), 'a complete status without exit 0 proof must break R52');
  } finally { fs.rmSync(dirC, { recursive: true, force: true }); }
  console.log('\nPASS: ' + n + ' conformance tests');
}

try { main(); } catch (e) { console.error('FAIL ' + (e.message || e)); process.exit(1); }
