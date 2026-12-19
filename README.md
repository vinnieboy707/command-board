# command-board

Chenzo's command board: is the stack running 24/7, what stops him, and what he must still clear.

Three static pages, no build step, no dependencies:

- `index.html` — the board: live project health (owner sign-in), uptime blockers worst first, live Base reads, audit gaps, decisions taken on my own authority.
- `live.html` — the mainnet hunt: watched Aave accounts read straight from chain, gas, our contract state, money held.
- `flow.html` — Honeycomb Flow: a frozen snapshot of the whole machine read at 2026-12-16 20:21 PST, not a live feed. It is published, so `npm test` checks it; whether it stays is Chenzo's call (READINESS.md R-OPS-2).

Open any of them in a browser, or serve the folder with `python3 -m http.server`.

A failed chain read shows as FAILED, never as zero.

## Projects panel (live loop health)

Section 0 of `index.html` reads `public.loop_health` and the open rows of `public.project_instructions` from the Chronos
Supabase project (`https://cgahfflzotplqsanetbb.supabase.co`), worst state first, every 60 s. Its logic lives in
`loop-health.js` so Node can test it.

- Sign-in is a Supabase email magic link (`POST /auth/v1/otp`, `create_user: false`). No password, no service key.
- The page carries only the project's publishable key (`PUBLISHABLE_KEY` in `loop-health.js`, the same key
  chronos-console ships). It is not a secret: row-level security lets only the signed-in owner (`is_owner()`) read.
- Signed out, the panel shows a sign-in button and nothing else. A failed read, or an empty answer, shows FAILED.
- The hand-typed blockers stay below it and fold away only once the live panel has data.
- For the link to land back here, the board's address must be in the Supabase project's Auth redirect URLs.

## Gate

```
npm test
```

Runs `check.js`: every page and script exists, every inline and included script compiles, local links resolve, no
`TODO`/`FIXME`/`XXX`/`HACK` markers, no secret-looking string in any file, and the only key shipped is a publishable
one. Then `test/loop-health.test.js` runs the panel's fetch logic against a local fake of Supabase Auth and PostgREST.
It exits non-zero on any failure.
