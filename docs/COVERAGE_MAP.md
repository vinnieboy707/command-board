# Coverage map — command-board

Read of the live repository on 2026-12-31 (commit `469640d`). Rules are the numbered root rules
(R01-R55) in the root AGENTS.md and the local `AGENTS.md`.

## Entry points and exports

| Item | Kind | Test that covers it, or GAP | AGENTS rules met / broken |
| --- | --- | --- | --- |
| `index.html` | app page (the board) | `check.js` (18 -> 22 checks: compiles, links, markers, secret scan), `test/pages.test.js` (panel helpers, 60 s refresh, FAILED) | R07, R26 met; R25 fix below |
| `live.html` | app page (mainnet hunt) | `check.js`, `test/pages.test.js` (batch failure, address validation, no empty catch) | R07, R25 met; fixed below |
| `flow.html` | app page (Honeycomb flow) | `check.js` now includes it in PAGES; `test/pages.test.js` (gap bar width, data rows, no external script) | R51 met (was untested) |
| `loop-health.js` | module, 12 exports (`SUPABASE_URL`, `PUBLISHABLE_KEY`, `RANK`, `sortWorstFirst`, `fmtQuiet`, `sendMagicLink`, `sessionFromHash`, `refreshSession`, `readHealth`, `readWithSession`, `panelHtml`, `esc`) | `test/loop-health.test.js` (8 tests against a fake Supabase), `test/pages.test.js` (every exported function named in a test) | R51, R52 met |
| `check.js` | repo gate script | run by `npm test` and `check:all`; `test/pages.test.js` proves the raw-key pattern fails on a planted key (exit 1) then passes (exit 0) | R16, R26 met |
| `package.json` | entry points (`test`, `check:all`) | `test/run-all.js` runs every check; conformance asserts both scripts exist | R16, R54 met |
| `.agents/handoff.mjs`, `.githooks/*` | workflow (handoff kit) | `.agents/test/handoff.test.mjs`, run by `check:all` | R01-R03 met |
| `.github/workflows` | workflows | none (GitHub Pages serves `main` directly) | n/a |
| `handoff/log/*`, `OPEN-WORK.json` | ledger data | `node .agents/handoff.mjs` board; not a shipped page | n/a |

## Services and schemas

| Item | Kind | Test or GAP | Rules |
| --- | --- | --- | --- |
| Supabase project `cgahfflzotplqsanetbb`: `public.loop_health` view, `public.project_instructions`, `public.cell_log` | external service + DB views | `test/loop-health.test.js` fakes PostgREST and asserts the exact table names and query strings; live RLS is Chenzo's item R-SEC-3 (on the handoff board) | R08 (named tables), R26 met; live RLS blocked on Chenzo |
| Supabase Auth magic link `/auth/v1/otp` | auth service | `test/loop-health.test.js` (request shape, `create_user:false`, no password) | R06 met |
| Ethereum / Base RPC hosts in `live.html` (`H`, `C`, `POOL`, `WL`) | read-only chain reads | `test/pages.test.js` pins FAILED handling and address validation; live chain values not checked here | R07, R14 met |

## Faults found and fixed (red then green)

1. **Fault (R-TEST-3):** in `live.html`, a batch `eth_call` that threw was caught with an empty catch, so every
   call in that batch was silently dropped and counted as no row (a failed read became zero). Also the watchlist
   `address` was not validated before an `eth_call`.
   **Red:** new `test/pages.test.js` checks for `fail+=batch.length` and the address regex failed
   (`npm test` exit 1 before the fix; asserted by the failing pattern check).
   **Fix:** a failed batch now adds its call count to `fail`, invalid addresses are counted in `badAddrs`, and both
   render `N reads FAILED — not counted as zero`. Empty catches got `// strict:` reasons.
   **Green:** `npm run check:all` exits **0**.
2. **Fault (R-SEC-6):** `check.js` did not catch a raw 32-byte private key (`0x` + 64 hex).
   **Red:** `test/pages.test.js` plant test: before the pattern was added `node check.js` exited **0** on the planted
   file; after the pattern it exits **1** (`holds no secret`), and exits **0** after cleanup.
3. **Fault (R25):** `index.html` and `live.html` had empty `catch(e){}` blocks. Fixed with `// strict:` reasons;
   `scripts/conformance.js` fails listing `R25` if one returns.

4. **Fault (R-TEST-4):** `flow.html` set the gap bar width as `width:'+pct+'` with no `%` unit, so the bar did
   not draw. **Red:** the new `test/pages.test.js` check for `style="width:'+pct+'%"` failed; `npm run check:all`
   exited **1**. **Fix:** added the `%` unit. **Green:** `npm run check:all` exited **0** (check.js 21 checks,
   8 loop-health tests, 9 page tests, 3 conformance tests, 26 conformance rules passed / 30 not applicable / 0 broken,
   25 handoff tests).

## Conformance

`node scripts/conformance.js` reads `AGENTS.md` (handoff block, gate, non-negotiables, root-file rules) and evaluates
every rule R01-R55. Red proof: a temporary unlisted root file makes it print `BROKEN R46` and exit **1**;
after removing it, `conformance: PASS`, exit **0**.

## Check command

`npm run check:all` (`node test/run-all.js`) runs: `check.js`, `test/loop-health.test.js`, `test/pages.test.js`,
`test/conformance.test.js`, `scripts/conformance.js`, `.agents/test/handoff.test.mjs`. It stops at the first failure.

## Gaps left

- Live Supabase row level security for the two tables is Chenzo's item (R-SEC-3) and is not tested here.
- CSP headers and the GitHub branch protection are open handoff items (R-SEC-1, R-SEC-5, owner/Claude).
- `live.html` and `index.html` chain reads are not run against a live RPC in the tests (offline tests only).
