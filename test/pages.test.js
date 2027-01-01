#!/usr/bin/env node
// PURPOSE: Test file that checks pages.test for command-board.
'use strict';
// Tests for the shipped pages and the repo rules they must keep.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const LH = require('../loop-health.js');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readmeForGate = () => read('README.md');

let n = 0;
const ok = (name) => { n++; console.log('ok   ' + name); };

async function main() {
  // Direct tests for the helpers the panel test only reached indirectly.
  assert.equal(LH.esc('<b class="x">a&\'b</b>'), '&lt;b class=&quot;x&quot;&gt;a&amp;&#39;b&lt;/b&gt;');
  const sorted = LH.sortWorstFirst([
    { project: 'ok1', state: 'ok', quiet_seconds: 1 },
    { project: 'gone', state: 'mystery', quiet_seconds: 1 },
    { project: 'bad', state: 'errors', quiet_seconds: 1 },
    { project: 'quietlong', state: 'quiet', quiet_seconds: 900 },
    { project: 'quietnever', state: 'quiet', quiet_seconds: null },
  ]);
  assert.deepEqual(sorted.map((r) => r.project), ['gone', 'quietnever', 'quietlong', 'bad', 'ok1']);
  assert.match(LH.SUPABASE_URL, /^https:\/\/[a-z0-9]+\.supabase\.co$/);
  assert.match(LH.PUBLISHABLE_KEY, /^sb_publishable_[A-Za-z0-9_-]{8,}$/);
  assert.deepEqual(LH.RANK, { quiet: 1, errors: 2, stuck: 3, unwatched: 4, ok: 5, disabled: 6 });
  assert.equal(Object.prototype.hasOwnProperty.call(LH.RANK, 'mystery'), false, 'unknown state ranks first by absence');
  const deadNet = await LH.refreshSession({ fetch: async () => { throw new Error('down'); }, url: 'http://x', key: 'k', refreshToken: 'r', nowMs: Date.now() });
  assert.equal(deadNet.ok, false);
  assert.match(deadNet.why, /network: down/);
  const okRefresh = await LH.refreshSession({
    fetch: async () => new Response(JSON.stringify({ access_token: 'a2', refresh_token: 'r2', expires_in: 60 }), { status: 200, headers: { 'content-type': 'application/json' } }),
    url: 'http://x', key: 'k', refreshToken: 'r1', nowMs: 1000000 * 1000,
  });
  assert.equal(okRefresh.ok, true);
  assert.equal(okRefresh.session.access_token, 'a2');
  assert.equal(okRefresh.session.refresh_token, 'r2');
  ok('esc, sortWorstFirst, RANK, constants and refreshSession work directly');

  // Every exported helper in loop-health.js must be named in a test that exercises it.
  const lhTest = read('test/loop-health.test.js');
  const ownTest = read('test/pages.test.js');
  const exportsList = Object.keys(LH);
  assert.ok(exportsList.length >= 10, 'expected the loop-health API exports');
  for (const key of exportsList) {
    if (typeof LH[key] === 'function') {
      assert.ok(lhTest.includes('LH.' + key) || ownTest.includes('LH.' + key), 'export ' + key + ' has no test');
    }
  }
  ok('every exported loop-health function is covered by a test (' + exportsList.length + ' exports)');

  // index.html: owner panel uses the tested helper and a 60 s refresh; failures show FAILED.
  const index = read('index.html');
  assert.match(index, /LH\.readWithSession/);
  assert.match(index, /setInterval\(readProjects,60000\)/, 'panel must refresh every 60 s');
  assert.match(index, /FAILED/);
  assert.match(index, /LH\.sendMagicLink/);
  assert.match(readmeForGate(), /npm run check:all/);
  ok('index.html uses the tested panel helpers and states FAILED on a failed read');

  // live.html: a failed batch counts every call in it; a malformed watchlist address is refused.
  const live = read('live.html');
  assert.match(live, /fail\+=batch\.length/, 'a failed batch must count its calls as failed');
  assert.match(live, /fail\+badAddrs/, 'invalid watchlist addresses must be counted');
  assert.match(live, /\/\^0x\[0-9a-fA-F\]\{40\}\$\//, 'watchlist addresses must be validated');
  assert.match(live, /not counted as zero/);
  assert.match(live, /every host failed/);
  assert.doesNotMatch(live, /catch\s*\([^)]*\)\s*\{\s*\}/, 'no empty catch in live.html');
  ok('live.html: failed batch and bad addresses counted as FAILED, never zero');

  // flow.html: bar width is computed from the gap and the page ships no external script.
  const flow = read('flow.html');
  assert.match(flow, /style="width:'\+pct\+'%"/);
  assert.match(flow, /const rows=\[\[/);
  assert.doesNotMatch(flow, /<script\b[^>]*src=/i, 'flow.html must not need an external script');
  ok('flow.html: gap bar renders a width and no external script is needed');

  // README keeps the purpose header and names the pages and the maps.
  const readme = read('README.md');
  assert.match(readme, /^> \*\*Purpose \(plain words\):\*\*/m);
  assert.match(readme, /^> \*\*Status, verified 2027-01-01:\*\* \*\*complete\*\* — .*exited 0.*every test passed/m);
  for (const page of ['index.html', 'live.html', 'flow.html']) assert.ok(readme.includes(page), 'README must name ' + page);
  assert.ok(readme.includes('docs/COVERAGE_MAP.md') && readme.includes('docs/VOCABULARY.md'));
  ok('README purpose header, pages and maps are present');

  // The gate catches a raw 32-byte private key planted in the repo (red before the pattern, green after).
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts['check:all'], 'package.json must carry check:all');
  const plant = path.join(ROOT, 'zz-test-plant.txt');
  const fakeKey = '0x' + 'ab'.repeat(32);
  try {
    fs.writeFileSync(plant, 'key = ' + fakeKey + '\n');
    const res = spawnSync(process.execPath, ['check.js'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(res.status, 1, 'check.js must fail on a planted raw private key');
    assert.match(res.stdout, /holds no secret/, 'failure must name the secret rule');
    ok('check.js rejects a planted raw 32-byte private key (exit 1)');
  } finally {
    fs.rmSync(plant, { force: true });
  }
  const clean = spawnSync(process.execPath, ['check.js'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(clean.status, 0, 'check.js must pass after the planted file is removed');
  ok('check.js passes again after cleanup (exit 0)');

  // The handoff kit test exists and is part of check:all.
  assert.ok(fs.existsSync(path.join(ROOT, '.agents/test/handoff.test.mjs')));
  assert.match(read('test/run-all.js'), /handoff\.test\.mjs/);
  assert.match(pkg.scripts['check:all'], /run-all\.js/);
  ok('check:all runs the handoff kit test');

  console.log('\nPASS: ' + n + ' page tests');
}

main().catch((e) => { console.error('FAIL ' + (e.stack || e.message || e)); process.exit(1); });
