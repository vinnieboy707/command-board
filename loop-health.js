// PURPOSE: Loop-health.js — the Projects panel's logic, kept apart from the page so Node can test it.
// loop-health.js — the Projects panel's logic, kept apart from the page so Node can test it.
// It signs the owner in with a Supabase email magic link (no password), then reads public.loop_health and the open
// rows of public.project_instructions over PostgREST with the session token. The only key here is the project's
// publishable key: it is not a secret, row-level security protects the data, and signed-out visitors read nothing.
// A failed read is FAILED, never zero and never ok.
(function (root) {
  'use strict';

  // The Chronos project (the hub). The key is the one chronos-console ships in lib/realcheck.cjs (PORTAL_KEY).
  var SUPABASE_URL = 'https://cgahfflzotplqsanetbb.supabase.co';
  var PUBLISHABLE_KEY = 'sb_publishable_exkb61LomNl-4_hFaxmPvg_YJm7TIXn';

  // Worst first. A state this page does not know sorts above everything, so a new state is never hidden.
  var RANK = { quiet: 1, errors: 2, stuck: 3, unwatched: 4, ok: 5, disabled: 6 };
  var LABEL = { quiet: 'QUIET', errors: 'ERRORS', stuck: 'STUCK', unwatched: 'UNWATCHED', ok: 'OK', disabled: 'OFF' };

  function rank(state) { return Object.prototype.hasOwnProperty.call(RANK, state) ? RANK[state] : 0; }

  function sortWorstFirst(rows) {
    return rows.slice().sort(function (a, b) {
      var d = rank(a.state) - rank(b.state);
      if (d) return d;
      // a project that never beat is quieter than any that did
      var qa = a.quiet_seconds == null ? Infinity : a.quiet_seconds;
      var qb = b.quiet_seconds == null ? Infinity : b.quiet_seconds;
      if (qa !== qb) return qb - qa;
      if ((b.errors_last_hour || 0) !== (a.errors_last_hour || 0)) return (b.errors_last_hour || 0) - (a.errors_last_hour || 0);
      return String(a.project).localeCompare(String(b.project));
    });
  }

  function fmtQuiet(sec) {
    if (sec == null) return 'never beat';
    sec = Math.max(0, Math.floor(Number(sec)));
    if (sec < 60) return sec + 's';
    if (sec < 3600) return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
    if (sec < 86400) return Math.floor(sec / 3600) + 'h ' + Math.floor((sec % 3600) / 60) + 'm';
    return Math.floor(sec / 86400) + 'd ' + Math.floor((sec % 86400) / 3600) + 'h';
  }

  function authHeaders(key, token) {
    var h = { apikey: key, Accept: 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return h;
  }

  async function bodyOf(r) {
    var text = await r.text();
    try { return JSON.parse(text); } catch (e) { return text; }
  }

  function whyOf(status, body) {
    var m = body && typeof body === 'object' ? (body.msg || body.message || body.error_description || body.error || '') : String(body || '');
    return 'HTTP ' + status + (m ? ': ' + String(m).slice(0, 200) : '');
  }

  // POST /auth/v1/otp — Supabase emails the magic link. create_user is false: this door never makes a new account.
  async function sendMagicLink(o) {
    var url = o.url + '/auth/v1/otp?redirect_to=' + encodeURIComponent(o.redirectTo);
    var headers = authHeaders(o.key);
    headers['Content-Type'] = 'application/json';
    try {
      var r = await o.fetch(url, { method: 'POST', headers: headers, body: JSON.stringify({ email: o.email, create_user: false }) });
      if (r.ok) return { ok: true };
      return { ok: false, why: whyOf(r.status, await bodyOf(r)) };
    } catch (e) {
      return { ok: false, why: 'network: ' + e.message };
    }
  }

  // The magic link lands back here with the session in the URL fragment (implicit flow).
  function sessionFromHash(hash, nowMs) {
    var p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    if (p.get('error') || p.get('error_description')) {
      return { error: p.get('error_description') || p.get('error') };
    }
    var at = p.get('access_token');
    if (!at) return null;
    var exp = Number(p.get('expires_at')) || Math.floor((nowMs || Date.now()) / 1000) + (Number(p.get('expires_in')) || 3600);
    return { access_token: at, refresh_token: p.get('refresh_token') || '', expires_at: exp };
  }

  // POST /auth/v1/token?grant_type=refresh_token — a new access token from the refresh token.
  async function refreshSession(o) {
    var headers = authHeaders(o.key);
    headers['Content-Type'] = 'application/json';
    try {
      var r = await o.fetch(o.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: headers, body: JSON.stringify({ refresh_token: o.refreshToken }) });
      var b = await bodyOf(r);
      if (!r.ok || !b || !b.access_token) return { ok: false, why: whyOf(r.status, b) };
      var exp = b.expires_at || Math.floor((o.nowMs || Date.now()) / 1000) + (b.expires_in || 3600);
      return { ok: true, session: { access_token: b.access_token, refresh_token: b.refresh_token || o.refreshToken, expires_at: exp } };
    } catch (e) {
      return { ok: false, why: 'network: ' + e.message };
    }
  }

  async function getJson(o, path) {
    var r = await o.fetch(o.url + path, { method: 'GET', headers: authHeaders(o.key, o.token) });
    var b = await bodyOf(r);
    if (!r.ok) return { ok: false, status: r.status, why: whyOf(r.status, b) };
    if (!Array.isArray(b)) return { ok: false, status: r.status, why: 'answer was not a list of rows' };
    return { ok: true, rows: b };
  }

  // GET /rest/v1/loop_health and GET /rest/v1/project_instructions?status=eq.open, both as the signed-in owner.
  // → { ok:true, rows } worst first, each row carrying its open instructions; or { ok:false, status, why }.
  async function readHealth(o) {
    try {
      var both = await Promise.all([
        getJson(o, '/rest/v1/loop_health?select=*'),
        getJson(o, '/rest/v1/project_instructions?select=id,to_project,action,reason,created_at&status=eq.open&order=created_at.asc'),
      ]);
      var h = both[0], ins = both[1];
      if (!h.ok) return { ok: false, status: h.status, why: 'loop_health: ' + h.why };
      if (!ins.ok) return { ok: false, status: ins.status, why: 'project_instructions: ' + ins.why };
      // Row-level security answers a signed-in stranger with an empty list, not an error. No rows is not "all fine".
      if (h.rows.length === 0) return { ok: false, status: 200, why: 'no projects came back: this account is not the owner, or the project-loop migration is not applied' };
      var byProject = {};
      ins.rows.forEach(function (i) { (byProject[i.to_project] = byProject[i.to_project] || []).push(i); });
      var rows = sortWorstFirst(h.rows).map(function (r) {
        var copy = {};
        Object.keys(r).forEach(function (k) { copy[k] = r[k]; });
        copy.instructions = byProject[r.project] || [];
        return copy;
      });
      return { ok: true, rows: rows };
    } catch (e) {
      return { ok: false, status: 0, why: 'network: ' + e.message };
    }
  }

  // One read with the stored session; an expired token is refreshed once and the read asked again.
  // → { result, session } where session is the one to keep (null means sign in again).
  async function readWithSession(o) {
    var s = o.session;
    if (!s || !s.access_token) return { result: { ok: false, status: 401, why: 'signed out' }, session: null };
    var now = Math.floor((o.nowMs || Date.now()) / 1000);
    if (s.expires_at && s.expires_at - 30 <= now && s.refresh_token) {
      var f = await refreshSession({ fetch: o.fetch, url: o.url, key: o.key, refreshToken: s.refresh_token, nowMs: o.nowMs });
      if (!f.ok) return { result: { ok: false, status: 401, why: 'session expired and refresh failed: ' + f.why }, session: null };
      s = f.session;
    }
    var res = await readHealth({ fetch: o.fetch, url: o.url, key: o.key, token: s.access_token });
    if (!res.ok && res.status === 401 && s.refresh_token) {
      var g = await refreshSession({ fetch: o.fetch, url: o.url, key: o.key, refreshToken: s.refresh_token, nowMs: o.nowMs });
      if (!g.ok) return { result: { ok: false, status: 401, why: 'token refused and refresh failed: ' + g.why }, session: null };
      s = g.session;
      res = await readHealth({ fetch: o.fetch, url: o.url, key: o.key, token: s.access_token });
    }
    return { result: res, session: s };
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // The panel body for one read. A failure is one FAILED line with its reason; it never shows a count.
  function panelHtml(result) {
    if (!result || !result.ok) {
      return '<div class="live"><div><span>project health</span><b class="bad">FAILED</b></div><div class="note">' +
        esc(result && result.why ? result.why : 'no answer') + '</div></div>';
    }
    var body = result.rows.map(function (r) {
      var st = String(r.state);
      var label = LABEL[st] || st.toUpperCase();
      var ins = r.instructions.map(function (i) { return esc(i.action) + (i.reason ? ' — ' + esc(i.reason) : ''); }).join('<br>');
      return '<tr><td>' + esc(r.project) + '</td><td><span class="chip L' + esc(st) + '">' + esc(label) + '</span></td>' +
        '<td>' + esc(fmtQuiet(r.quiet_seconds)) + '</td><td>' + esc(Number(r.errors_last_hour) || 0) + '</td>' +
        '<td>' + esc(Number(r.open_instructions) || 0) + (ins ? '<div class="note">' + ins + '</div>' : '') + '</td></tr>';
    }).join('');
    return '<table><thead><tr><th>Project</th><th>State</th><th>Quiet</th><th>Errors 1h</th><th>Open</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  var api = {
    SUPABASE_URL: SUPABASE_URL, PUBLISHABLE_KEY: PUBLISHABLE_KEY, RANK: RANK,
    sortWorstFirst: sortWorstFirst, fmtQuiet: fmtQuiet, sendMagicLink: sendMagicLink, sessionFromHash: sessionFromHash,
    refreshSession: refreshSession, readHealth: readHealth, readWithSession: readWithSession, panelHtml: panelHtml, esc: esc,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LoopHealth = api;
})(typeof window !== 'undefined' ? window : this);
