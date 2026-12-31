#!/usr/bin/env node
// PURPOSE: Test file that checks loop health.test for command-board.
'use strict';
// Local test for loop-health.js. A small HTTP server stands in for the Chronos Supabase project:
//   POST /auth/v1/otp                       stands in for Supabase Auth sending the magic-link email
//   POST /auth/v1/token?grant_type=refresh_token  stands in for Supabase Auth refreshing the session
//   GET  /rest/v1/loop_health               stands in for PostgREST reading the public.loop_health view
//   GET  /rest/v1/project_instructions      stands in for PostgREST reading open rows of public.project_instructions
// The panel's own functions run against it with Node's real fetch, so the request shape is the one the browser sends.
const http = require('node:http');
const assert = require('node:assert/strict');
const LH = require('../loop-health.js');

const KEY = 'sb_publishable_testkey123';
const GOOD = 'token-good';
const FRESH = 'token-fresh';

const HEALTH = [
  { project: 'portal', enabled: true, expected_seconds: null, quiet_seconds: null, errors_last_hour: 0, open_instructions: 0, state: 'unwatched' },
  { project: 'chronos', enabled: true, expected_seconds: 300, quiet_seconds: 42, errors_last_hour: 0, open_instructions: 1, state: 'ok' },
  { project: 'keeper', enabled: true, expected_seconds: 300, quiet_seconds: 9000, errors_last_hour: 0, open_instructions: 0, state: 'quiet' },
  { project: 'relay', enabled: true, expected_seconds: 900, quiet_seconds: 60, errors_last_hour: 3, open_instructions: 0, state: 'errors' },
  { project: 'honeycomb', enabled: false, expected_seconds: 600, quiet_seconds: 10, errors_last_hour: 0, open_instructions: 0, state: 'disabled' },
  { project: 'research', enabled: true, expected_seconds: 1800, quiet_seconds: null, errors_last_hour: 0, open_instructions: 0, state: 'quiet' },
  { project: 'newbie', enabled: true, expected_seconds: 60, quiet_seconds: 5, errors_last_hour: 0, open_instructions: 0, state: 'mystery' },
  { project: 'stuckone', enabled: true, expected_seconds: 60, quiet_seconds: 5, errors_last_hour: 0, open_instructions: 2, state: 'stuck' },
];
const INSTR = [
  { id: 7, to_project: 'chronos', action: 'switch_mode', reason: 'go shadow <b>now</b>', created_at: '2026-12-15T00:00:00Z' },
];

let mode = 'ok';
const seen = [];

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    seen.push({ method: req.method, path: u.pathname, query: u.search, headers: req.headers, body: raw });
    if (req.headers.apikey !== KEY) return send(res, 401, { message: 'Invalid API key' });
    if (req.method === 'POST' && u.pathname === '/auth/v1/otp') return send(res, 200, {});
    if (req.method === 'POST' && u.pathname === '/auth/v1/token') {
      if (u.searchParams.get('grant_type') !== 'refresh_token') return send(res, 400, { error: 'bad grant' });
      if (JSON.parse(raw).refresh_token !== 'refresh-1') return send(res, 400, { error_description: 'Invalid Refresh Token' });
      return send(res, 200, { access_token: FRESH, refresh_token: 'refresh-2', expires_in: 3600, token_type: 'bearer' });
    }
    if (u.pathname.startsWith('/rest/v1/')) {
      const auth = req.headers.authorization || '';
      if (mode === 'down') return send(res, 503, { message: 'upstream down' });
      if (auth !== 'Bearer ' + GOOD && auth !== 'Bearer ' + FRESH) return send(res, 401, { message: 'JWT expired' });
      if (mode === 'stranger') return send(res, 200, []);
      if (mode === 'garbage') return send(res, 200, '<html>not json</html>');
      if (u.pathname === '/rest/v1/loop_health') return send(res, 200, HEALTH);
      if (u.pathname === '/rest/v1/project_instructions') return send(res, 200, INSTR);
    }
    return send(res, 404, { message: 'no route' });
  });
});

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;
  const base = { fetch, url, key: KEY };
  let n = 0;
  const ok = (name) => { n++; console.log('ok   ' + name); };

  // 1. the magic link request
  seen.length = 0;
  const sent = await LH.sendMagicLink({ ...base, email: 'owner@example.com', redirectTo: 'https://board.example/command-board/' });
  assert.equal(sent.ok, true);
  const otp = seen[0];
  assert.equal(otp.method, 'POST');
  assert.equal(otp.path, '/auth/v1/otp');
  assert.equal(new URLSearchParams(otp.query).get('redirect_to'), 'https://board.example/command-board/');
  assert.equal(otp.headers.apikey, KEY);
  assert.equal(otp.headers.authorization, undefined, 'no bearer before sign-in');
  assert.deepEqual(JSON.parse(otp.body), { email: 'owner@example.com', create_user: false });
  ok('magic link: POST /auth/v1/otp with apikey, redirect_to, create_user false, no password');

  // 2. the link lands back with the session in the fragment
  const s = LH.sessionFromHash('#access_token=' + GOOD + '&expires_in=3600&refresh_token=refresh-1&token_type=bearer&type=magiclink', 1000000000000);
  assert.deepEqual(s, { access_token: GOOD, refresh_token: 'refresh-1', expires_at: 1000003600 });
  assert.deepEqual(LH.sessionFromHash('#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'), { error: 'Email link is invalid or has expired' });
  assert.equal(LH.sessionFromHash(''), null);
  ok('session read from the URL fragment, and an expired link is an error');

  // 3. the read: request shape and worst-first order
  mode = 'ok'; seen.length = 0;
  const r = await LH.readHealth({ ...base, token: GOOD });
  assert.equal(r.ok, true, r.why);
  assert.equal(seen.length, 2);
  for (const q of seen) {
    assert.equal(q.method, 'GET');
    assert.equal(q.headers.apikey, KEY);
    assert.equal(q.headers.authorization, 'Bearer ' + GOOD);
  }
  const hq = seen.find((q) => q.path === '/rest/v1/loop_health');
  const iq = seen.find((q) => q.path === '/rest/v1/project_instructions');
  assert.ok(hq && iq, 'both tables asked');
  assert.equal(new URLSearchParams(iq.query).get('status'), 'eq.open');
  ok('read: GET loop_health and project_instructions?status=eq.open with apikey + Authorization Bearer <session token>');

  assert.deepEqual(r.rows.map((x) => x.project), ['newbie', 'research', 'keeper', 'relay', 'stuckone', 'portal', 'chronos', 'honeycomb']);
  assert.equal(r.rows.find((x) => x.project === 'chronos').instructions[0].action, 'switch_mode');
  ok('worst first: unknown state, quiet (never beat, then longest), errors, stuck, unwatched, ok, disabled');

  const html = LH.panelHtml(r);
  assert.match(html, /QUIET/);
  assert.match(html, /never beat/);
  assert.match(html, /2h 30m/);
  assert.ok(!html.includes('<b>now</b>'), 'instruction text is escaped');
  assert.ok(html.indexOf('newbie') < html.indexOf('chronos'), 'rendered in the sorted order');
  ok('panel renders states, quiet time, errors and escaped open instructions');

  // 4. the FAILED path: never zero, never ok
  for (const [m, token, want] of [['down', GOOD, /HTTP 503/], ['ok', 'bad-token', /HTTP 401/], ['stranger', GOOD, /not the owner/], ['garbage', GOOD, /not a list/]]) {
    mode = m;
    const f = await LH.readHealth({ ...base, token });
    assert.equal(f.ok, false, m);
    assert.match(f.why, want);
    const fh = LH.panelHtml(f);
    assert.match(fh, /FAILED/);
    assert.ok(!/<table|>0<|OK/.test(fh), m + ': a failure shows no table, no zero and no OK');
  }
  const dead = await LH.readHealth({ fetch, url: 'http://127.0.0.1:1', key: KEY, token: GOOD });
  assert.equal(dead.ok, false);
  assert.match(LH.panelHtml(dead), /FAILED/);
  ok('FAILED on HTTP error, refused token, empty answer (not owner), non-JSON and unreachable host');

  // 5. an expired session is refreshed once, then read again
  mode = 'ok'; seen.length = 0;
  const w = await LH.readWithSession({ ...base, session: { access_token: 'stale', refresh_token: 'refresh-1', expires_at: 9999999999 } });
  assert.equal(w.result.ok, true, w.result.why);
  assert.equal(w.session.access_token, FRESH);
  const tok = seen.find((q) => q.path === '/auth/v1/token');
  assert.equal(new URLSearchParams(tok.query).get('grant_type'), 'refresh_token');
  assert.equal(seen.filter((q) => q.path === '/rest/v1/loop_health').pop().headers.authorization, 'Bearer ' + FRESH);
  const bad = await LH.readWithSession({ ...base, session: { access_token: 'stale', refresh_token: 'nope', expires_at: 9999999999 } });
  assert.equal(bad.session, null, 'a dead refresh token signs out');
  assert.equal(bad.result.ok, false);
  const none = await LH.readWithSession({ ...base, session: null });
  assert.equal(none.session, null);
  ok('a 401 refreshes once with grant_type=refresh_token; a dead refresh signs out');

  assert.equal(LH.fmtQuiet(59), '59s');
  assert.equal(LH.fmtQuiet(61), '1m 1s');
  assert.equal(LH.fmtQuiet(90000), '1d 1h');
  ok('quiet time formats');

  server.close();
  console.log('\nPASS: ' + n + ' loop-health tests');
}

main().catch((e) => { server.close(); console.error('FAIL ' + (e && e.stack || e)); process.exit(1); });
