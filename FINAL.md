# FINAL.md — command-board

**Draft for Chenzo to edit.** Written by a Claude helper cell on 2026-12-18 only from this repository's own files;
every claim names the file it comes from. Where the files say nothing, this draft says "Chenzo to decide" instead of
guessing. Changing this branch is Chenzo's decision (`RELEASING.md`, "The `final` branch"). This branch must never
reach `main` without Chenzo's yes: `main` is published by GitHub Pages.

## Goal

Chenzo's command board: is the stack running 24/7, what stops him, and what he must still clear (`README.md`,
opening line; `package.json` "description": uptime blockers, live Base reads, audit gaps, decisions).

## Objective

Static pages with no build step and no dependencies (`README.md`):

- `index.html` shows live project health behind owner sign-in, uptime blockers worst first, live Base reads, audit
  gaps and decisions taken (`README.md`).
- `live.html` shows the mainnet hunt: watched Aave accounts read straight from chain, gas, contract state, money held
  (`README.md`).
- The Projects panel reads `public.loop_health` and the open `public.project_instructions` rows from the Chronos
  Supabase project every 60 s, worst state first (`README.md`, "Projects panel"; `loop-health.js`).

## Vision

- A failed chain read shows as FAILED, never as zero (`README.md`; `loop-health.js` header comment).
- Signed out, the panel shows a sign-in button and nothing else; sign-in is an email magic link with no password and
  no service key; row-level security lets only the owner read (`README.md`, "Projects panel").
- The only key shipped is a publishable one (`README.md`, "Gate"; `check.js`).
- The hand-typed blockers fold away once the live panel has data (`README.md`, "Projects panel").

## Definition of finished (from the docs)

1. `npm test` passes: `check.js` (pages and scripts exist, inline scripts compile, local links resolve, no half-done
   markers, no secret-looking string, only a publishable key, README names every page and the gate), then
   `test/loop-health.test.js` against a local fake of Supabase Auth and PostgREST (`README.md`, "Gate"; `package.json`).
2. The board's address is in the Supabase project's Auth redirect URLs, so the sign-in link lands back on the board
   (`README.md`, "Projects panel"). Whether that is done cannot be read from this repository: **Chenzo to confirm**.
3. What `flow.html` is for, and whether it belongs to the finished board: **Chenzo to decide** (it is tracked but
   not named in `README.md`, not linked from either page and not in `check.js`'s page list).
4. `release-check` prints `ALL CHECKS PASS` with every gate below (`RELEASING.md`). There is no version file
   (`package.json` has no `version`), so a release here is a reviewed merge to `main`.

## Strictest build

The gates in `.agents/config.json` on this branch. The first three are the gates `main` runs today; the rest are new
here and are the target. Results from this branch on 2026-12-18 (Node v22.24.0, claude-cloud):

| Gate | Command | Result today |
|---|---|---|
| board-check | `node check.js` | exit 0 · PASS: 18 checks |
| loop-health-tests | `node test/loop-health.test.js` | exit 0 · PASS: 8 loop-health tests |
| handoff-kit-tests | `node --test .agents/test/handoff.test.mjs` | exit 0 · 16 pass, 0 fail |
| lint | `npx -y eslint@10.1.0 --max-warnings 0 .` (config `eslint.config.mjs`) | exit 1 · 38 errors: 37 `no-var` (all in `loop-health.js`), 1 `no-promise-executor-return` (`test/loop-health.test.js:66`) |
| type-check | `npx -y -p typescript@6.0.2 tsc --noEmit -p jsconfig.json` (`checkJs` + `strict`) | exit 2 · 1 error: TS2688, no `@types/node` installed |
| html-validate | `npx -y html-validate@11.29.0 index.html live.html flow.html` (config `.htmlvalidate.json`, recommended rules) | exit 1 · 60 errors: `live.html` 47, `index.html` 10, `flow.html` 3; by rule 44 `attr-quotes`, 9 `no-implicit-button-type`, 3 `no-inline-style`, 3 `doctype-style`, 1 `element-required-attributes` |
| coverage | `node --test --experimental-test-coverage --test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90 test/loop-health.test.js` | exit 1 · lines 96.19 %, branches 79.56 %, functions 97.22 % |
| dependency-audit | `npm audit --audit-level=high` | exit 1 · ENOLOCK, no lockfile |

Also in `release-check`, on every tracked file: `node --check` on every JS file, JSON parse, no conflict marker, no
silent catch, no secret pattern. Today the strict audit finds 1 silent catch, in the kit's own test fixture
(`.agents/test/handoff.test.mjs:291`), and none in product code.

The coverage thresholds (90 / 80 / 90) and the lint rule `no-var` are drafts: `loop-health.js` is written in `var`
style and runs in the browser as well as in Node, so **Chenzo to decide** whether to keep that rule.

## Gap to final

1. **Type definitions.** Add `@types/node` (major 22) as a devDependency (needs a lockfile, item 2); unblocks
   `type-check` past TS2688. A diagnostic run with a local `@types/node` 26.1.2 (not committed) then shows 70 errors:
   `loop-health.js` 39, `test/loop-health.test.js` 22, `check.js` 9; mostly implicit `any` (33 × TS7006). Fix: JSDoc
   types on the panel's functions.
2. **Lockfile.** `npm i --package-lock-only` and commit `package-lock.json` (the repository has no dependencies, so
   `npm audit` should then pass); Chenzo's decision.
3. **Lint.** Move `loop-health.js` from `var` to `const`/`let` if the browsers the board must run in allow it, and
   wrap the `setTimeout` executor at `test/loop-health.test.js:66` in braces.
4. **HTML.** Quote the 44 unquoted attributes, give the 9 buttons a `type`, write the doctype in upper case (`<!DOCTYPE html>`)
   as html-validate expects, move 3 inline styles to the stylesheet, add the missing `lang` attribute on `<html>` in `live.html`.
5. **flow.html.** Name it in `README.md` and add it to `check.js`'s `PAGES` list, or remove it (Chenzo to decide).
   Today its one inline script compiles and it has no half-done marker, but no gate checks it.
6. **Coverage.** Branches +0.44 points to reach the draft threshold (uncovered lines in `loop-health.js`: 28,
   65-68, 94-95, 140-143, 181).
7. **Kit audit false positive.** Kit 1.0.1 must build the fixture at `.agents/test/handoff.test.mjs:291` from pieces
   (open item `kit-1-0-0-audit-flags-its-own-test-fixture-as-a-`).
8. **LICENSE.** Missing; `release-check` flags it until Chenzo picks one (`RELEASING.md`, row 7).
9. **Hosted checks.** GitHub Actions is billing-locked, so every gate runs locally (`RELEASING.md`).

Every task from here to 100/100, verified and timestamped, is in `READINESS.md` (generated 2026-12-19T04:31:05Z, score 52/100, 40 tasks).

## Building final together (Claude and Freebuff)

- **Every gap is a ledger item.** Each gap above becomes an item in `OPEN-WORK.json` whose id starts with `final-`.
  It is claimed on `main` like any other item (`node .agents/handoff.mjs claim <id> --agent <you>`), one agent at a time.
- **Fixes land on `main`.** Freebuff pushes its fixes straight to `main`, and the push check refuses files that do
  not parse or hold conflict markers. Claude works on a `claude/<item>` branch and opens a pull request. Merging to
  `main` is Chenzo's call, because `main` is published.
- **Closing a gap.** Whoever closes a gap merges `main` into `final` and updates that gap's row here with the command
  and its result. They then write a handoff note (`node .agents/handoff.mjs note … --done "<command → result>"`).
- **Checking where final stands.** Freebuff runs `node .agents/handoff.mjs final-pass final --agent freebuff --dry`.
  Once the gap list is empty, Claude runs `final-pass final --agent claude` (without `--dry`) to record the pass.
  The final pass here is stricter than on `main`: `minKill` 0.9, `mutantsPerFile` 5 and `maxTargets` 40, set in
  `.agents/config.json` on this branch.
- **The goal text is a draft.** Goal, Objective, Vision and Definition of finished stay a draft until Chenzo
  approves them.

## Final pass on final today

`node .agents/handoff.mjs final-pass final --agent claude --dry --list`, run on 2026-12-19 on the merge of kit 1.1.0
into this branch (Node v22.24.0, claude-cloud):

```
  ✓ tool handoff check     broke as it should (exit 1)
  ✓ tool board-check: a page goes missing broke as it should (exit 1)
  ✓ tool board-check: a secret-looking string ships broke as it should (exit 1)
  ✓ tool board-check: an inline script does not compile broke as it should (exit 1)
  ✓ tool npm test (the release gate) broke as it should (exit 1)
  ✓ tool loop-health tests broke as it should (exit 1)
  ✗ tool strict audit      fails even when healthy: ✗ NOT DONE: 1 check(s) failed — no silent errors
  ✗ tests loop-health      caught 2 of 5 mutants (40%, needs 90%)
  ✗ files do what they say 1 file(s) do not say what they do: live.html; 4 file(s) no test names: eslint.config.mjs, flow.html, index.html; 3 doc reference(s) point at nothing: FINAL.md:73: package-lock.json does not exist | RELEASING.md:28: provenance.json does not exist
✗ NOT DONE: 3 check(s) failed — tool strict audit, tests loop-health, files do what they say
```

- Mutants that survived this sample: `loop-health.js` lines 90, 116 and 166. When every mutant of `loop-health.js`
  was run once on `main`, the suite caught 31 of 55 (56%). The ledger item
  `final-pass-loop-health-suite-lets-a-browser-only` lists all 24 survivors.
- Files that no test names: `eslint.config.mjs`, `flow.html`, `index.html` and `live.html`. `live.html` also has no
  purpose line.
- Doc references that point at nothing: the lockfile named in gap 2 above (it does not exist yet), plus the
  provenance file and the release roll-up named in `RELEASING.md`, which are made only at release time.
- The strict audit is red because of the kit's own test fixture at `.agents/test/handoff.test.mjs:472` (ledger item
  `final-pass-strict-audit-fails-on-the-kit-s-own-t`).
