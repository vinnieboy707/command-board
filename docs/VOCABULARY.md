# Vocabulary — command-board

Each term names its source and the plain meaning of every starred or jargon word.
Every term names the file and token of the test that fails when the term stops being true.

## Term: FAILED
- Plain meaning: a read did not return usable data. The page says FAILED and never shows a zero or `ok` in its place.
- Source: README.md ("A failed chain read shows as FAILED, never as zero"); root AGENTS.md R07 / R3.
- Enforced by: `test/pages.test.js` :: `a failed batch must count its calls as failed`

## Term: loop health
- Plain meaning: one row per project that says if its last loop ran on time and whether it has recent errors. Starred word: "loop" means a repeating job; "quiet" means no heartbeat yet.
- Source: README.md "Projects panel"; `loop-health.js` `RANK`.
- Enforced by: `test/loop-health.test.js` :: `worst first: unknown state, quiet (never beat, then longest), errors, stuck, unwatched, ok, disabled`

## Term: publishable key
- Plain meaning: the public browser key (`sb_publishable_…`) that is safe to ship. Row level security lets only the signed-in owner read. The service-role/secret key never ships.
- Source: README.md "Projects panel"; root AGENTS.md R26.
- Enforced by: `check.js` :: `loop-health.js carries only a publishable key`

## Term: watchlist
- Plain meaning: the JSON list of Aave accounts the live page reads. An address that is not `0x` plus 40 hex characters is refused (starred word: "address" means an account id).
- Source: README.md "live.html"; `live.html` `WL`.
- Enforced by: `test/pages.test.js` :: `watchlist addresses must be validated`

## Term: gap bar
- Plain meaning: the coloured bar on `flow.html` whose width shows how far an account's health is below the line (starred word: "health" means collateral value divided by debt).
- Source: README.md "flow.html"; `flow.html` `pct`.
- Enforced by: `test/pages.test.js` :: `gap bar renders a width`

## Term: handoff note
- Plain meaning: the entry a commit writes before it is made, saying what changed and what is next. It is required by the repo hook.
- Source: AGENTS.md "Shared handoff"; root AGENTS.md R01.
- Enforced by: `scripts/conformance.js` :: `handoff kit or its test is missing`

## Term: machine tag
- Plain meaning: the label on a command that says which computer it runs on (`PHONE`, `LAPTOP` or `BOTH`).
- Source: root AGENTS.md R27.
- Enforced by: `scripts/conformance.js` :: `README commands do not name their machine`

## Term: complete
- Plain meaning: a project, file or item is complete only when its full check ran on the current code, exited 0, and showed every test passed with strict lint, strict TypeScript and strict Python clean (each where the project uses that language or tool). A check that was not run, was skipped, or did not exit 0 means not complete. A code change after the check makes the claim out of date until the check is run again.
- Source: root AGENTS.md R16 (one gate command exits 0) and R32 (evidence before claim); README.md "Gate".
- Enforced by: `test/conformance.test.js` :: `complete is defined as a full check that exited 0`
