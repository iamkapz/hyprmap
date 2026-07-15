# Hyprmap

Real-time discovery ranked by **review velocity, not lifetime volume**. Google Maps tells you
what has always been good; Hyprmap tells you what is *becoming* good — before it peaks.

> **North Star:** weekly sessions that end in a real-world action (Directions / Save / Book).

## Layout

```
docs/           architecture, ADRs, decision changelog
db/schema.sql   the ledger + derived tables (append-only, enforced by trigger)
packages/
  engine/       ← the single source of truth for scoring. Start here.
apps/web/       discovery site + capture app
```

## The engine

`packages/engine` owns every formula: delight scoring, velocity, trust filtering, ranking.
It exists because the same formulas were copy-pasted across five prototypes and drifted —
one scored three ratings 8.2 while another scored them 7.4. Nothing else may reimplement them.

```bash
cd packages/engine && npm test     # 26 tests, no dependencies
```

The tests encode the product's promises, so tuning a constant breaks a named promise
rather than silently changing behaviour:

- one 🤯 scores 7.0, not 10 — smoothing means a dish earns its way up
- steady lifetime popularity is **not** hot — the entire thesis, as an assertion
- a surging small-city dish beats a big-city dish coasting on volume
- a 3-rating fluke does **not** beat a well-evidenced surge
- a badly-rated dish never trends, however fast ratings arrive
- the trust filter flags and never deletes; the ledger is never mutated

## Build order

1. **`packages/engine`** — done, tested. No external dependencies.
2. **`db/schema.sql`** — done. Apply to a local Postgres to develop against.
3. **API + batch job** — next. The batch is a 15-min scheduled task (ADR-0001).
4. **Wire `apps/web`** to the API and drop the prototype's inline data.

You do **not** need the Google Places API to start: first-party ratings are the primary
source (ADR-0002), and Places only seeds cold-start. See `docs/CHANGELOG.md`.

## Provisional by design

The delight anchors, smoothing strength, recent window, and the choice between raw and
confidence-weighted ranking are **placeholders awaiting the feasibility study**. They are
isolated in the engine so the study changes one file. Don't treat them as settled.
