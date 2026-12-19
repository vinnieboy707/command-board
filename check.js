#!/usr/bin/env node
'use strict';
// Gate for command-board: a static site with inline scripts.
// It checks the files that ship, compiles every inline script, resolves local
// links, and refuses half-done markers. Exits non-zero on any failure.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = __dirname;
let checks = 0;
const failures = [];

// pass(name): count one check and print it as ok.
function pass(name) { checks++; console.log('ok   ' + name); }
// fail(name, why): count one check, record it as a failure and print why.
function fail(name, why) { checks++; failures.push(name + ': ' + why); console.log('FAIL ' + name + ' — ' + why); }

// Every page GitHub Pages publishes from main; each must exist, compile, link only to files here and be named in README.md.
const PAGES = ['index.html', 'live.html', 'flow.html'];
const SCRIPTS = ['loop-health.js'];
const TESTS = ['test/loop-health.test.js', 'test/live.test.js', 'test/flow.test.js', 'test/check.test.js'];
const FILES = [...PAGES, ...SCRIPTS, ...TESTS, 'README.md'];

for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { fail(f, 'file missing'); continue; }
  if (fs.statSync(p).size === 0) { fail(f, 'file is empty'); continue; }
  pass(f + ' exists and is not empty');
}

const LOCAL = /^(?![a-z][a-z0-9+.-]*:|\/\/|#)/i;

for (const f of PAGES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const text = fs.readFileSync(p, 'utf8');

  const scripts = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((s) => s.trim());
  if (scripts.length === 0) {
    fail(f + ' inline JS compiles', 'no inline script found');
  } else {
    let broke = false;
    scripts.forEach((src, i) => {
      try {
        new vm.Script(src, { filename: f + ' script ' + (i + 1) });
      } catch (e) {
        broke = true;
        fail(f + ' inline JS compiles', 'script ' + (i + 1) + ': ' + e.message);
      }
    });
    if (!broke) pass(f + ' inline JS compiles (' + scripts.length + ' block(s))');
  }

  const refs = [...text.matchAll(/\b(?:href|src)\s*=\s*["']?([^"'\s>]+)/gi)]
    .map((m) => m[1])
    .filter((u) => LOCAL.test(u) && !u.startsWith('?'));
  for (const ref of refs) {
    const target = path.join(ROOT, ref.split('?')[0]);
    if (fs.existsSync(target)) pass(f + ' link ' + ref + ' resolves');
    else fail(f + ' link ' + ref + ' resolves', 'no such file');
  }

  const left = text.match(/\b(TODO|FIXME|XXX|HACK)\b/);
  if (left) fail(f + ' has no half-done marker', 'found ' + left[1]);
  else pass(f + ' has no half-done marker');
}

// Standalone scripts the pages include: they must compile and carry no half-done marker.
for (const f of [...SCRIPTS, ...TESTS]) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const text = fs.readFileSync(p, 'utf8');
  try {
    new vm.Script(text, { filename: f });
    pass(f + ' compiles');
  } catch (e) {
    fail(f + ' compiles', e.message);
  }
  const left = text.match(/\b(TODO|FIXME|XXX|HACK)\b/);
  if (left) fail(f + ' has no half-done marker', 'found ' + left[1]);
  else pass(f + ' has no half-done marker');
}

// No secret may ship: every file (except this one) is refused if it matches any pattern below.
// A 64-hex value counts as a raw private key when it follows a key-ish name (private key, secret key,
// signer/wallet key, pk) or stands alone on a line; a 64-hex in prose, such as a transaction hash, is
// not flagged. The patterns are built from pieces so this file does not match itself.
const HEX64 = '(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])';
const SECRET = [
  ['a service-role key name', new RegExp('service' + '_role', 'i')],
  ['a Supabase secret key', new RegExp('sb' + '_secret_')],
  ['a JWT (legacy anon or service key)', new RegExp('ey' + 'J[A-Za-z0-9_-]{10,}\\.ey' + 'J')],
  ['a private key block', new RegExp('-----BEGIN [A-Z ]*PRIVATE' + ' KEY-----')],
  ['a live payment key', new RegExp('sk' + '_live_')],
  ['a raw private key', new RegExp('(?:priv(?:ate)?|secret|signer|wallet)[_ -]?key\\W{0,6}' + HEX64 + '|\\bpk\\W{1,6}' + HEX64, 'i')],
  ['a raw private key', new RegExp('^[ \\t]*[\'"]?' + HEX64 + '[\'"]?[ \\t,;]*$', 'm')],
  ['a GitHub token', new RegExp('\\b(?:gh' + '[pousr]_[A-Za-z0-9]{36,}|github' + '_pat_[A-Za-z0-9_]{22,})')],
  ['an AWS access key', new RegExp('\\b(?:AK' + 'IA|AS' + 'IA)[0-9A-Z]{16}\\b')],
  ['an OpenAI key', new RegExp('\\bs' + 'k-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}')],
];
// walk(dir): every file under dir, skipping .git and node_modules.
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === '.git' || d.name === 'node_modules') return [];
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}
let secretHits = 0;
for (const p of walk(ROOT)) {
  const rel = path.relative(ROOT, p);
  if (rel === 'check.js') continue;
  const text = fs.readFileSync(p, 'utf8');
  for (const [what, re] of SECRET) {
    if (re.test(text)) { secretHits++; fail(rel + ' holds no secret', 'looks like ' + what); }
  }
}
if (!secretHits) pass('no secret-looking string in any file');

// The only key a page may carry is a publishable one.
const lh = path.join(ROOT, 'loop-health.js');
if (fs.existsSync(lh)) {
  const m = fs.readFileSync(lh, 'utf8').match(/PUBLISHABLE_KEY = '([^']*)'/);
  if (m && /^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(m[1])) pass('loop-health.js carries only a publishable key');
  else fail('loop-health.js carries only a publishable key', m ? 'PUBLISHABLE_KEY is not sb_publishable_…' : 'no PUBLISHABLE_KEY constant');
}

const readme = path.join(ROOT, 'README.md');
if (fs.existsSync(readme)) {
  const text = fs.readFileSync(readme, 'utf8');
  const missing = PAGES.filter((p) => !text.includes(p));
  if (missing.length) fail('README names every page', 'missing ' + missing.join(', '));
  else pass('README names every page');
  if (/npm test/.test(text)) pass('README states the gate command');
  else fail('README states the gate command', 'no "npm test" line');
}

console.log('\n' + (failures.length ? 'FAILED: ' + failures.length + ' of ' + checks + ' checks' : 'PASS: ' + checks + ' checks'));
process.exit(failures.length ? 1 : 0);
