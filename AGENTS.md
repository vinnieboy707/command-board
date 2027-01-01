# AGENTS.md — command-board

<!-- handoff-protocol:start (kit 1.2.1) — keep this block first in AGENTS.md; every agent reads it before anything else -->
## 0. Shared handoff — every agent, every session (Claude sessions, Freebuff, Chenzo)

This repository is worked by more than one agent. These rules stop two agents doing the same task twice. The git
hooks enforce them; `--no-verify` is forbidden and is caught again at push and at release.

**Start of session (once per clone):**
`node .agents/handoff.mjs start --agent <claude|freebuff|chenzo> --device <name>`
installs the hooks and prints the board: which items are claimed, which are free, the last handoff entries, and any
commit made without the hooks. Device is a plain name for the machine (`vdizzle`, `H8S8`, `EJCZ`, `oracle-vm`,
`claude-cloud`, `freebuff-cloud`); on a Chronos device use its pairing code from `chronos device`. Never an IP or a place.

**Before work:** take one item and only one.
`node .agents/handoff.mjs claim <item> --agent <you>` — refused if another agent holds it. Commit and push the claim at
once so the others see it. No item for the work? `node .agents/handoff.mjs add "<title>" --next "<next>" --agent <you>`.
If you also work from another queue (Freebuff's `queue_rows`, a Claude channel task), the claim here is the one that
counts for this repository.

**Every commit:** one handoff entry, written before `git commit`:
`node .agents/handoff.mjs note --agent <you> --item <id|none> --did "<what changed>" --next "<exact next action>" [--docs "<docs updated>"] [--verify "<command → result>"] [--done "<proof>"]`
The hook refuses a commit with no entry, an entry for an item someone else holds, or code under item `none` that is
not a chore. It adds `Agent:`, `Device:`, `Work-Item:` and `Handoff:` trailers to the commit message.

**End of session:** `node .agents/handoff.mjs wrapup --agent <you>` must print `ALL CHECKS PASS`: committed, pushed
(read from the remote), an entry for every claim, docs and CHANGELOG updated for code and feat/fix commits, the strict
audit clean on changed files (no syntax error, conflict marker or silent catch), tests green. If it fails, the
session is not finished: fix it, or write the gap as the `next` of your entry and say so.

**Who pushes where:** Freebuff is the agent that is around the most, so it pushes its work straight to `main` (the
push check refuses files that do not parse or hold conflict markers). Claude sessions work on `claude/<item>` branches
and open pull requests. Both write the same handoff note on every commit.

**Version releases:** follow `RELEASING.md`. Claude makes the final pass first:
`node .agents/handoff.mjs final-pass <version> --agent claude` proves every tool can break, every test can fail and
every file does what it says. `release-check <version>` refuses a version without that passing record, and a version
replaces the current one only if it passes every gate the last release passed. Freebuff can see where a version stands
with `final-pass <version> --agent freebuff --dry`.

**The `final` branch** is shared work: its gaps are ledger items named `final-…`, claimed like any other item.

The full process is in `CONTRIBUTING.md`; the format is in `handoff/README.md`; the target is the `final` branch
(`FINAL.md` there).
<!-- handoff-protocol:end -->

## 1. This repository

command-board is Chenzo's command board (`package.json` description; `README.md`): is the stack running 24/7, what
stops him, and what he must still clear. It is static pages with no build step and no dependencies, served by GitHub
Pages from `main`:

- `index.html` — the board: live project health (owner sign-in), uptime blockers worst first, live Base reads, audit
  gaps, decisions.
- `live.html` — the mainnet hunt: watched Aave accounts read straight from chain, gas, contract state, money held.
- `loop-health.js` — the Projects panel's logic, kept apart from the page so Node can test it. It carries only the
  Supabase publishable key, which is not a secret (`README.md`, "Projects panel").

Open either page in a browser, or serve the folder with `python3 -m http.server`.

- Tests / gate: `npm test` runs `check.js` (every page and script exists, inline scripts compile, local links
  resolve, no half-done markers, no secret-looking string, only a publishable key) and then
  `test/loop-health.test.js` (the panel's fetch logic against a local fake of Supabase Auth and PostgREST).
- Anything that lands on `main` is published by GitHub Pages: merging is Chenzo's.
- **Complete (strict rule):** a project, file or item is complete only when its full check ran on the current code, exited 0, and showed every test passed with strict lint, strict TypeScript and strict Python clean (each where the project uses that language or tool). A check that was not run, was skipped, or did not exit 0 means not complete. A code change after the check makes the claim out of date until the check is run again. `docs/VOCABULARY.md` (Term: complete) defines it; `scripts/conformance.js` R52 fails when the definition is weakened or a status claims complete without exit 0 and all-tests-passed evidence.
