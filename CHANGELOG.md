# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- check.js checks flow.html too (it exists, its inline script compiles, its local links resolve, no half-done marker), since GitHub Pages publishes it; README names it as a snapshot. The final pass now plants bugs in live.html, flow.html and check.js and expects the new tests to catch each.
- check.js: the secret scan also refuses a raw 64-hex private key (after a key-ish name, or alone on a line), GitHub tokens, AWS access key ids and OpenAI keys; `test/check.test.js` plants each in a temp copy and expects the gate to fail, and is part of `npm test` (R-SEC-6).
- flow.html: the gap bars draw: their width now carries `%` (a unitless CSS width is ignored); `test/flow.test.js` runs the page offline and checks every bar, and is part of `npm test` (R-TEST-4).
- live.html: a batch of watched accounts that throws, is not a list, or leaves out an account is counted as "N reads FAILED" (and the next RPC host is tried) instead of vanishing from the book; `test/live.test.js` runs the page offline and is part of `npm test` (R-TEST-3).
- Kit 1.0.4: the pre-push hook checks only the commits a push brings, so merging main into a branch no longer blocks the push.

### Added

- Handoff kit 1.1.0: Claude's final pass (tools can break, tests can fail, files do what they say) gates every
- Handoff kit 1.1.1: the Python canary lands after a module docstring (it was inside it, so those test files looked unable to fail), mutants are planted only in code (never in comments, strings or docstrings), the mutant sample stays the same while the code is unchanged, long runs print progress, and docs may name `FINAL.md` and release-time files.
- Handoff kit 1.2.0: the final pass also checks every public function: it says what it does (comment, docstring or NatSpec), a test calls it, and every function the docs name exists (`final-pass <version> --only functions`).
- Handoff kit 1.2.1: the function check treats a script with no exports (a browser page, a CLI) as all public, and counts Solidity errors, events and modifiers, interface functions and SQL functions as defined when the docs name them.
  release; Freebuff pushes straight to main and the push must parse.
- Shared Claude + Freebuff handoff protocol (kit 1.0.0): `AGENTS.md`, `CONTRIBUTING.md`, `RELEASING.md`,
  `SECURITY.md`, the ledger `OPEN-WORK.json`, `handoff/` (log, device profiles, baseline), the tool
  `.agents/handoff.mjs` with its tests, and the git hooks in `.githooks/`.
- Strict release gate: `node .agents/handoff.mjs release-check <version>` runs `node check.js`,
  `node test/loop-health.test.js` and the kit tests, plus the strict audit and the secret scan.
