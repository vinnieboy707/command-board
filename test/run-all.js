#!/usr/bin/env node
// PURPOSE: Test file that checks run all for command-board.
'use strict';
// One command for command-board: runs every check and exits non-zero on any failure or warning.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const steps = [
  ['site gate', 'check.js'],
  ['loop-health tests', 'test/loop-health.test.js'],
  ['page rule tests', 'test/pages.test.js'],
  ['conformance test', 'test/conformance.test.js'],
  ['conformance check', 'scripts/conformance.js'],
  ['purpose and rules tests', 'test/purpose-rules.test.js'],
  ['handoff kit tests', '.agents/test/handoff.test.mjs'],
];

let failed = 0;
for (const [label, file] of steps) {
  const res = spawnSync(process.execPath, [file], { cwd: ROOT, stdio: 'inherit' });
  if (res.status !== 0) {
    failed++;
    console.error('check:all FAILED at ' + label + ' (' + file + ') exit ' + res.status);
    break;
  }
}
if (failed) process.exit(1);
console.log('check:all: PASS');
