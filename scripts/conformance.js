#!/usr/bin/env node
// PURPOSE: Operator script that runs conformance for command-board.
'use strict';
// Conformance check for command-board. Reads AGENTS.md and the shared numbered rule list
// (R01-R55, root AGENTS.md) and fails listing each BROKEN rule ID.
// Run: node scripts/conformance.js   (exit 0 = no broken rule, exit 1 = broken or warning)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

const RULES = {
  R01: 'Every commit has a handoff note; no --no-verify',
  R02: 'A work item is claimed before work; double claim refused',
  R03: 'Handoff wrapup prints ALL CHECKS PASS',
  R04: 'Completeness rule: no done claim while doable work remains',
  R05: 'Version release needs a passing final-pass record',
  R06: 'R1 money-safe-coding: no sign/send/key read without checks',
  R07: 'R3 failed read is FAILED, never zero',
  R08: 'R2 honeycomb-ops: only a fill counts; tables named',
  R09: 'R4 measured-edge: numbers carry n, window, source, bound',
  R10: 'R7 profit-and-positions: no profit without a row',
  R11: 'Profit floor removed: must be 0, net above zero wins',
  R12: 'Contract floor target setMinProfitBps(1), owner-only',
  R13: 'Owner-call spend ceiling default 1.00 USD, missing price refused',
  R14: 'Four facts: chain ids, contract address, RPC order, secrets outside tree',
  R15: 'Proof or refuse: eth_getCode and operator() before a send',
  R16: 'One gate command exits 0 or the change does not land',
  R17: 'POLICIES.md and DEFINITIONS.md byte copies pinned by hash',
  R18: 'Tiered agent boards linked, overseer each, written reasons',
  R19: 'AI resources and skills listed, local files win',
  R20: 'Model fallback order fixed, missing key is OFF',
  R21: 'API route registry: 13 APIs, dead never READY',
  R22: 'Connected apps read-only unless asked; no handle/key in docs',
  R23: 'No any, @ts-ignore, @ts-nocheck, silencing casts',
  R24: 'No weakened strict or test config',
  R25: 'No empty catch; record, rethrow, or // strict: <reason>',
  R26: 'No secret in a file, a command, a log or a reply',
  R27: 'Every terminal command names its machine',
  R28: 'Pickup commands name a device and carry no secret',
  R29: 'DRY_RUN stays the default; no signed transaction without authorization',
  R30: 'Money limits change in policy.json plus a test',
  R31: 'Generated blocks are never hand-edited',
  R32: 'Evidence before claim: exit code and output',
  R33: 'Resolve loop: regression test fails before the fix',
  R34: 'Env canon: names listed, required names in .env.example',
  R35: 'Known-error ledger row for every past fault',
  R36: 'Profit tracking: one row per attempt with audit line',
  R37: 'verify:strict runs every check, stops on first regression',
  R38: 'Active listening: every part heartbeat max 30000 ms',
  R39: 'One runner lock per host/key; restart resumes state',
  R40: 'Dry run default; no_sender signs nothing; quotes fresh',
  R41: 'Every negative result has a written response; UNKNOWN fee refused',
  R42: 'Dead stops and reports once, exit 3',
  R43: 'Host supervision stays installed',
  R44: 'Fire guardrails 1-10 have named tests',
  R45: 'Backlog rules: fee, dust, events, no tx.origin/selfdestruct, no sentinel',
  R46: 'New root files are in the layout allowlist',
  R47: 'Every docs/*.md is linked from README or docs/INDEX.md',
  R48: 'Root Markdown is linted (one H1, closed fences, links)',
  R49: 'package.json scripts are the only entry points and reachable',
  R50: 'Runtime output never committed',
  R51: 'Every export, workflow, schema and entry point mapped with test or GAP',
  R52: 'Every vocabulary term, policy and rule has an enforcing test',
  R53: 'One conformance check reads AGENTS.md rules and lists broken rule IDs',
  R54: 'One command runs all checks and exits non-zero on failure or warning',
  R55: 'Product held to the AGENTS.md standard and README purpose header kept',
};

const ROOT_FILES = new Set([
  'AGENTS.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'OPEN-WORK.json', 'READINESS.md', 'README.md',
  'RELEASING.md', 'SECURITY.md', 'check.js', 'flow.html', 'index.html', 'live.html', 'loop-health.js', 'package.json',
]);
const ENTRY_POINTS = ['index.html', 'live.html', 'flow.html', 'loop-health.js', 'check.js', 'package.json'];

function read(rel, root = ROOT) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function exists(rel, root = ROOT) { return fs.existsSync(path.join(root, rel)); }
function walk(dir, rel = '') {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (d.name === '.git' || d.name === 'node_modules') continue;
    const r = rel ? rel + '/' + d.name : d.name;
    if (d.isDirectory()) out.push(...walk(path.join(dir, d.name), r));
    else if (d.isFile()) out.push(r);
  }
  return out;
}

// Patterns are built from pieces so this file never matches itself (same rule as check.js).
const SECRET_PATTERNS = [
  ['raw private key', new RegExp('0x' + '[0-9a-fA-F]{64}')],
  ['Supabase secret key', new RegExp('sb' + '_secret_' + '[A-Za-z0-9_-]{16,}')],
  ['service role key name', new RegExp('service' + '_role', 'i')],
  ['JWT', new RegExp('ey' + 'J[A-Za-z0-9_-]{10,}\\.ey' + 'J')],
  ['PEM private key block', new RegExp('-----BEGIN [A-Z ]*PRIVATE' + ' KEY-----')],
  ['Stripe live key', new RegExp('sk' + '_live_' + '[A-Za-z0-9]{10,}')],
  ['GitHub token', new RegExp('gh' + 'p_' + '[A-Za-z0-9]{20,}')],
];

// The strict meaning of "complete" (docs/VOCABULARY.md): a completion claim needs proof
// that the full check ran on the current code and exited 0 with every test passed and
// strict lint, strict TypeScript and strict Python clean where the repo uses them.
const COMPLETE_CLAUSES = [
  ['ran on the current code', /(?:ran|run) on the current code/i],
  ['exit 0', /exit(?:ed)? 0/i],
  ['every test passed', /every test passed|all tests passed/i],
  ['strict lint', /strict lint/i],
  ['strict TypeScript', /strict TypeScript/i],
  ['strict Python', /strict Python/i],
];

function completeDefinitionProblems(vocab) {
  const blocks = vocab.split(/^## Term: /m).slice(1);
  const complete = blocks.find((b) => b.split('\n')[0].trim().toLowerCase() === 'complete');
  if (!complete) return ['term "complete" is missing from docs/VOCABULARY.md'];
  const problems = [];
  for (const [label, re] of COMPLETE_CLAUSES) {
    if (!re.test(complete)) problems.push('complete: definition lost clause "' + label + '"');
  }
  return problems;
}

function completeClaimProblems(text, where) {
  const problems = [];
  for (const line of text.split('\n')) {
    if (!/^>\s*\*\*Status\b.*\bcomplete\b/i.test(line)) continue;
    if (!/exit 0/i.test(line)) problems.push(where + ' status claims complete without exit 0 evidence');
    if (!/all tests passed|every test passed/i.test(line)) problems.push(where + ' status claims complete without all tests passed evidence');
  }
  return problems;
}

function runConformance(root = ROOT) {
  const readRoot = (rel) => read(rel, root);
  const existsRoot = (rel) => exists(rel, root);
  const broken = [];
  const passed = [];
  const na = [];
  const ok = (id) => passed.push(id);
  const bad = (id, why) => broken.push({ id, title: RULES[id], why });
  const skip = (id) => na.push(id);

  const files = walk(root);
  const texts = files.map((f) => ({ f, t: readRoot(f, root) }));
  const agents = existsRoot('AGENTS.md') ? readRoot('AGENTS.md', root) : '';
  const agentsRead = ['handoff-protocol:start', '## 0. Shared handoff', '## 1. This repository', 'Every commit'].every((k) => agents.includes(k));

  // R01-R04: handoff kit and its tests.
  const handoffKit = existsRoot('.agents/handoff.mjs') && existsRoot('.githooks/pre-commit') && existsRoot('.githooks/commit-msg') && existsRoot('.githooks/pre-push');
  const handoffTest = existsRoot('.agents/test/handoff.test.mjs') ? readRoot('.agents/test/handoff.test.mjs', root) : '';
  if (handoffKit && existsRoot('.agents/test/handoff.test.mjs')) ok('R01'); else bad('R01', 'handoff kit or its test is missing');
  if (/claim/.test(handoffTest) && /refus/i.test(handoffTest)) ok('R02'); else bad('R02', 'handoff claim refusal has no test');
  if (/wrapup/.test(handoffTest) && /ALL CHECKS PASS/.test(handoffTest)) ok('R03'); else bad('R03', 'handoff wrapup has no test');
  if (existsRoot('docs/COVERAGE_MAP.md')) ok('R04'); else bad('R04', 'docs/COVERAGE_MAP.md is missing');
  skip('R05');

  // Page scripts: no signing or sending, no empty catch.
  const pageScripts = ['index.html', 'live.html', 'flow.html'].filter((f) => existsRoot(f)).flatMap((f) =>
    [...readRoot(f, root).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => ({ f, s: m[1] })).filter((x) => x.s.trim()));
  const allPageJs = pageScripts.map((x) => x.s).join('\n');
  const moves = /sendTransaction|eth_sendRawTransaction|signTransaction|PRIVATE_KEY\s*=/.test(allPageJs);
  if (!moves) { ok('R06'); ok('R29'); } else { bad('R06', 'a page script can sign or send'); bad('R29', 'a page script can sign without authorization'); }
  skip('R15');

  // R07 / R26 / R22 / R14: failed reads show FAILED; no secret ships.
  const live = existsRoot('live.html') ? readRoot('live.html', root) : '';
  const index = existsRoot('index.html') ? readRoot('index.html', root) : '';
  const failedRule = /fail\+=batch\.length/.test(live) && /not counted as zero/.test(live) && /FAILED/.test(index) && /FAILED/.test(live);
  if (failedRule) ok('R07'); else bad('R07', 'a failed batch or read can be counted as zero');
  const secretHits = [];
  for (const { f, t } of texts) {
    if (f === 'check.js' || f === 'scripts/conformance.js' || f === '.agents/handoff.mjs') continue;
    for (const [what, re] of SECRET_PATTERNS) if (re.test(t)) secretHits.push(f + ' (' + what + ')');
  }
  if (secretHits.length === 0) { ok('R26'); ok('R22'); ok('R14'); }
  else { bad('R26', 'secret-shaped value: ' + secretHits.join('; ')); bad('R22', secretHits.join('; ')); bad('R14', 'secret-shaped value in tree'); }

  for (const id of ['R08', 'R09', 'R10', 'R11', 'R12', 'R13', 'R17', 'R18', 'R19', 'R20', 'R21', 'R23', 'R24', 'R28', 'R30', 'R31', 'R34', 'R35', 'R36', 'R37', 'R38', 'R39', 'R40', 'R41', 'R42', 'R43', 'R44']) skip(id);

  const emptyCatch = pageScripts.filter((x) => /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(x.s)).map((x) => x.f);
  if (emptyCatch.length === 0) ok('R25'); else bad('R25', 'empty catch in ' + emptyCatch.join(', '));

  const pkg = existsRoot('package.json') ? JSON.parse(readRoot('package.json', root)) : {};
  const scripts = pkg.scripts || {};
  if (scripts.test && scripts['check:all'] && /check\.js/.test(scripts.test)) ok('R16');
  else bad('R16', 'package.json must carry test and check:all running check.js');
  const runner = existsRoot('test/run-all.js') ? readRoot('test/run-all.js', root) : '';
  const runsAll = /scripts\/conformance\.js/.test(runner) && /test\/pages\.test\.js/.test(runner) && /test\/loop-health\.test\.js/.test(runner) && /check\.js/.test(runner);
  if (scripts['check:all'] && runsAll) ok('R54');
  else bad('R54', 'check:all does not run check.js, the page tests and the conformance check');

  const readme = readRoot('README.md', root);
  if (/Machine: (PHONE|LAPTOP|BOTH)/.test(readme)) ok('R27'); else bad('R27', 'README commands do not name their machine');
  skip('R28');

  const cm = existsRoot('docs/COVERAGE_MAP.md') ? readRoot('docs/COVERAGE_MAP.md', root) : '';
  if (/exit 1/.test(cm) && /exit 0/.test(cm)) ok('R32'); else bad('R32', 'docs/COVERAGE_MAP.md has no exit-code evidence');
  if (/red/i.test(cm) && /green/i.test(cm)) ok('R33'); else bad('R33', 'docs/COVERAGE_MAP.md has no red-then-green proof');

  if (texts.every(({ f, t }) => f === 'scripts/conformance.js' || !/\b(tx\.origin|selfdestruct)\b/.test(t))) ok('R45');
  else bad('R45', 'tx.origin or selfdestruct found');

  const rootFiles = files.filter((f) => !f.includes('/'));
  const unknown = rootFiles.filter((f) => !ROOT_FILES.has(f));
  if (unknown.length === 0) ok('R46'); else bad('R46', 'unlisted root file(s): ' + unknown.join(', '));

  const docsMd = files.filter((f) => f.startsWith('docs/') && f.endsWith('.md') && f !== 'docs/INDEX.md');
  const unlinked = docsMd.filter((f) => !readme.includes(f));
  if (unlinked.length === 0) ok('R47'); else bad('R47', 'docs not linked from README: ' + unlinked.join(', '));

  const h1s = (readme.match(/^# /gm) || []).length;
  let open = false, bare = 0, fences = 0;
  for (const line of readme.split('\n')) {
    if (!line.startsWith('```')) continue;
    fences++;
    if (!open) { open = true; if (line.trim() === '```') bare++; } else open = false;
  }
  if (h1s === 1 && readme.trimStart().startsWith('# ') && fences % 2 === 0 && !open && bare === 0) ok('R48');
  else bad('R48', 'README markdown lint failed');

  if (scripts.test && scripts['check:all'] && readme.includes('check:all')) ok('R49'); else bad('R49', 'check:all missing or not named in README');

  const runtime = files.filter((f) => /(^|\/)(logs|state|dist|\.next|node_modules|__pycache__)\//.test(f));
  if (runtime.length === 0) ok('R50'); else bad('R50', 'runtime output committed: ' + runtime.slice(0, 5).join(', '));

  if (cm && ENTRY_POINTS.every((e) => cm.includes(e))) ok('R51'); else bad('R51', 'docs/COVERAGE_MAP.md does not name every entry point');

  const vocab = existsRoot('docs/VOCABULARY.md') ? readRoot('docs/VOCABULARY.md', root) : '';
  const blocks = vocab.split(/^## Term: /m).slice(1);
  const vp = [];
  if (blocks.length === 0) vp.push('no terms in docs/VOCABULARY.md');
  for (const block of blocks) {
    const name = block.split('\n')[0].trim();
    if (!/Plain meaning:/.test(block)) vp.push(name + ': no Plain meaning');
    if (!/Source:/.test(block)) vp.push(name + ': no Source');
    const m = block.match(/Enforced by: `([^`]+)`(?: :: `([^`]+)`)?/);
    if (!m) { vp.push(name + ': no Enforced by'); continue; }
    if (!existsRoot(m[1])) { vp.push(name + ': enforcing file missing ' + m[1]); continue; }
    if (m[2] && !readRoot(m[1], root).includes(m[2])) vp.push(name + ': token "' + m[2] + '" not found in ' + m[1]);
  }
  vp.push(...completeDefinitionProblems(vocab));
  vp.push(...completeClaimProblems(readme, 'README.md'));
  if (exists('CHANGELOG.md')) {
    for (const line of read('CHANGELOG.md').split('\n')) {
      if (/^#{1,6} .*\bcomplete\b/i.test(line) && !/exit 0/i.test(line)) vp.push('CHANGELOG.md heading claims complete without exit 0 evidence: ' + line.trim());
    }
  }
  if (vp.length === 0) ok('R52'); else bad('R52', vp.join('; '));

  if (agentsRead && existsRoot('scripts/conformance.js') && existsRoot('test/conformance.test.js')) ok('R53');
  else bad('R53', agentsRead ? 'conformance script or test missing' : 'AGENTS.md rule sections missing');

  if (/^> \*\*Purpose \(plain words\):\*\*/m.test(readme) && /^> \*\*Status, verified/m.test(readme)) ok('R55');
  else bad('R55', 'README purpose/status header missing');

  const seen = new Set([...passed, ...na, ...broken.map((b) => b.id)]);
  for (const id of Object.keys(RULES)) if (!seen.has(id)) bad(id, 'rule not evaluated');

  return { broken, passed, na, agentsRead };
}

if (require.main === module) {
  const res = runConformance();
  console.log('conformance: ' + res.passed.length + ' passed, ' + res.na.length + ' not applicable, ' + res.broken.length + ' broken; AGENTS.md read: ' + res.agentsRead);
  if (res.broken.length) {
    for (const b of res.broken) console.log('BROKEN ' + b.id + ': ' + b.title + ' — ' + b.why);
    process.exit(1);
  }
  console.log('conformance: PASS');
  process.exit(0);
}
module.exports = { runConformance, RULES };
