# command-board

> **Purpose (plain words):** Chenzo's command board: static web pages that show whether the stack is running 24/7, which blockers stop it, live Aave accounts read straight from Base, gas, our contract state and the money held.
>
> **Status, verified 2027-01-01:** **complete** — the full check ran on the current code and exited 0, and every test passed: `npm test` exit 0 and `npm run check:all` exit 0. This repo is JavaScript only, so strict lint, strict TypeScript and strict Python do not apply here. Live: `https://vinnieboy707.github.io/command-board/` (HTTP 200) and `https://vinnieboy707.github.io/command-board/live.html` (HTTP 200). Included in the USB "works" folder.
> **USB page:** https://vinnieboy707.github.io/chronos-docs/usb/out/INDEX.html

## How to use (beginner)

1. Open the live board: https://vinnieboy707.github.io/command-board/ (or open `index.html` from this folder in a browser).
2. Sign in with the owner email magic link to see the live projects panel. Without sign-in the panel stays hidden.
3. To check the code on your computer, run `npm test` in this folder. It must print `PASS` and exit 0.

Chenzo's command board: is the stack running 24/7, what stops him, and what he must still clear.

Three static pages, no build step, no dependencies:

- `index.html` — the board: live project health (owner sign-in), uptime blockers worst first, live Base reads, audit gaps, decisions taken on my own authority.
- `live.html` — the mainnet hunt: watched Aave accounts read straight from chain, gas, our contract state, money held.
- `flow.html` — the Honeycomb flow: a snapshot table of the hot accounts with a gap bar.

Open any file in a browser, or serve the folder with `python3 -m http.server` (Machine: BOTH (same command on either)).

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

```bash
npm test
npm run check:all   # every check: site gate, page logic, page rules, conformance, handoff kit
```

Repo maps: [docs/COVERAGE_MAP.md](docs/COVERAGE_MAP.md), [docs/VOCABULARY.md](docs/VOCABULARY.md) and [docs/FILE_PURPOSES.md](docs/FILE_PURPOSES.md).
`scripts/conformance.js` reads the AGENTS.md rules and fails listing each broken rule ID.

Runs `check.js`: every page and script exists, every inline and included script compiles, local links resolve, no
`TODO`/`FIXME`/`XXX`/`HACK` markers, no secret-looking string in any file, and the only key shipped is a publishable
one. Then `test/loop-health.test.js` runs the panel's fetch logic against a local fake of Supabase Auth and PostgREST.
It exits non-zero on any failure.
