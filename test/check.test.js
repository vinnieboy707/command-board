#!/usr/bin/env node
'use strict';
// Tests for check.js, the npm test gate: each case copies this repository to a temp folder,
// plants one problem, runs `node check.js` there and expects it to fail (or, for the clean
// copy and the harmless cases, to pass). Every fake secret is built from pieces at run time,
// so this file itself holds none. Real counterpart: check.js run on the real tree by npm test.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const HEX64 = 'ab'.repeat(32);

/** Copy the repository (without .git and node_modules) to a temp folder, let plant() change it, run check.js. */
function runCheck(plant) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-check-'));
  fs.cpSync(ROOT, dir, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(path.relative(ROOT, src) ? '/' + path.relative(ROOT, src) : '') });
  if (plant) plant(dir);
  const r = spawnSync(process.execPath, [path.join(dir, 'check.js')], { cwd: dir, encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: r.status, out: r.stdout + r.stderr };
}
// leak(text): plant text in notes/leak.txt. It sits in a subfolder, so the gate sees it only if check.js
// walk() recurses into folders: every leak case below is also a test of walk().
function leak(text) {
  return (dir) => { fs.mkdirSync(path.join(dir, 'notes'), { recursive: true }); fs.writeFileSync(path.join(dir, 'notes', 'leak.txt'), text); };
}

const cases = [
  ['a clean copy passes', null, 0, /PASS: \d+ checks/],
  ['a 0x 64-hex key named private_key fails', leak('private_key=0x' + HEX64 + '\n'), 1, /notes\/leak\.txt holds no secret — looks like a raw private key/],
  ['a 64-hex key in quotes after PRIVATE_KEY fails', leak('PRIVATE_KEY: "' + HEX64 + '"\n'), 1, /notes\/leak\.txt holds no secret — looks like a raw private key/],
  ['a 64-hex key alone on a line fails', leak('wallet backup\n0x' + HEX64 + '\n'), 1, /notes\/leak\.txt holds no secret — looks like a raw private key/],
  ['a GitHub classic token fails', leak('token ' + 'ghp' + '_' + 'A1'.repeat(18) + '\n'), 1, /looks like a GitHub token/],
  ['a GitHub fine-grained token fails', leak('github' + '_pat_' + '11ABC'.repeat(5) + '\n'), 1, /looks like a GitHub token/],
  ['an AWS access key id fails', leak('aws ' + 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP' + '\n'), 1, /looks like an AWS access key/],
  ['an OpenAI key fails', leak('openai ' + 's' + 'k-' + 'proj-' + 'Ab1'.repeat(16) + '\n'), 1, /looks like an OpenAI key/],
  ['flow.html with an inline script that does not compile fails', (dir) => {
    const f = path.join(dir, 'flow.html');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<script>', '<script>function (')); }, 1, /FAIL flow\.html inline JS compiles/],
  ['flow.html with a broken local link fails', (dir) => {
    const f = path.join(dir, 'flow.html');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('</body>', '<a href="gone.html">x</a></body>')); }, 1, /FAIL flow\.html link gone\.html resolves/],
  ['flow.html missing fails', (dir) => fs.rmSync(path.join(dir, 'flow.html')), 1, /FAIL flow\.html — file missing/],
  ['a 64-hex transaction hash in prose passes', leak('tx 0x' + HEX64 + ' confirmed in block 10\n'), 0, /PASS: \d+ checks/],
];

let failed = 0;
for (const [name, plant, code, want] of cases) {
  const r = runCheck(plant);
  if (r.code === code && want.test(r.out)) console.log('ok   ' + name);
  else { failed++; console.log('FAIL ' + name + ' — exit ' + r.code + ' (want ' + code + '), output ' + (want.test(r.out) ? 'matches' : 'lacks ' + want)); }
}
console.log('\n' + (failed ? 'FAILED: ' + failed + ' of ' + cases.length + ' tests' : 'PASS: ' + cases.length + ' tests'));
process.exit(failed ? 1 : 0);
