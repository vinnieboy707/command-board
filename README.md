# command-board

Chenzo's command board: is the stack running 24/7, what stops him, and what he must still clear.

Two static pages, no build step, no dependencies:

- `index.html` — the board: uptime blockers worst first, live Base reads, audit gaps, decisions taken on my own authority.
- `live.html` — the mainnet hunt: watched Aave accounts read straight from chain, gas, our contract state, money held.

Open either file in a browser, or serve the folder with `python3 -m http.server`.

A failed chain read shows as FAILED, never as zero.

## Gate

```
npm test
```

Runs `check.js`: every page exists, every inline script compiles, local links resolve, no `TODO`/`FIXME`/`XXX`/`HACK` markers. It exits non-zero on any failure.
