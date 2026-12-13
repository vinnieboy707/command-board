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

function pass(name) { checks++; console.log('ok   ' + name); }
function fail(name, why) { checks++; failures.push(name + ': ' + why); console.log('FAIL ' + name + ' — ' + why); }

const PAGES = ['index.html', 'live.html'];
const FILES = [...PAGES, 'README.md'];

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
