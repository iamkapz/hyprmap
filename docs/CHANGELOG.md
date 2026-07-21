# Decision changelog — July 2026

What changed in the docs, why, and what it means. Newest first. Entries here are decisions and corrections, not commits.

---

## Fixed — the trust filter would have excluded the launch cohort (promise change)

The cluster rule flagged any 3+ young accounts rating one dish within an hour. At pilot
launch **every** account is young, so the filter would have excluded exactly the organic
surges the product exists to detect. The device-diversity check the code's own comment
promised ("many young accounts, **few devices**") was computed and then discarded.

**Now:** coordination requires *device reuse* (sock puppets on shared hardware), or a
burst past `CLUSTER_HARD_SIZE` (8) even on distinct devices — device farms exist. Age
alone never excludes; the unreachable standalone `LOW_ACCOUNT_AGE` rule was dead code
and is removed. Tests pin all three cases, including "launch-day organic burst survives."

**Also:** `trust_meta` (device id, account age, distance) must be **derived server-side
by the API**, never accepted from the client — otherwise the filter is theater. Recorded
here so CAP-1 builds it that way; the system design §2.8 should say so explicitly.

---

## Added — rollup formulas moved INTO the engine before the batch could drift

Batch steps 5–6 write `place_score` and `geo_score`, but the engine had no rollup
functions — they were about to be written inline in `run.js`, recreating exactly the
drift the package exists to prevent. `packages/engine/src/rollup.js` now owns them:

- **A place is its top-3 rankable dishes** — a long mediocre tail can't drag a
  standout down; one fluke can't carry a place alone.
- **Map heat = confidence-damped velocity on an absolute 0–100 curve** (steady = 50).
  Same anti-volume-bias stance as `rankWeighted`; a tiny-sample spike can't light up
  a state. A scope with zero surviving events gets **no row** — a coverage gap on the
  map is absent, never a fake neutral glow.

All provisional; the study tunes `TOP_DISHES` and the heat curve alongside the rest.

---

## Built — the batch pipeline is real (M1 code-complete, awaiting Neon)

`packages/batch/run.js` implements steps 1–8 (step 7, called-it, still stubbed —
unchanged as an open item). Two hardenings beyond the LLD:

- **The watermark re-reads a 60-second overlap.** An event whose transaction began
  before the previous cutoff but committed after it has a `created_at` inside the
  already-read window and would otherwise be skipped forever. Idempotent UPSERTs
  make re-reading free.
- **A dead-man's ping was added to `batch.yml`.** `batch_run` rows cannot report a
  cron that never fires; only an external service alerting on *silence* can. Set the
  `HEALTHCHECK_URL` secret before enabling the schedule.

CI now runs the full pipeline end-to-end (fixtures → two runs → promises asserted)
against its Postgres service on every PR. The schedule stays disabled until a manual
run against Neon is green (BATCH-1/BATCH-7).

## The blocking gate narrowed — you can build now

**Was:** the roadmap and executive briefing say the Google Places API terms question "gates every real-data story" and blocks all of Phase 1. Status: Yellow.

**Now:** that was written *before* ADR-0002 made first-party ratings the primary source. Under the current architecture, Places only seeds cold-start. The ledger, capture app, scoring engine, trust filter, batch job and discovery UI all run on data Hyprmap owns outright and owes nobody.

**So:** the gate blocks the **seed**, not the **build**. Phase 1 engineering can start immediately and in parallel with the legal track. The API question still must be resolved before seeded data ships — it is genuinely blocking for cold-start coverage — but it is no longer blocking for the product's core.

**Action:** update the roadmap's "NOW" column and the executive briefing's status rationale. The risk is real but narrower than stated, and the project has been idling on a gate that moved.

---

## ADR-0006 added — recursive discovery model

Building the site surfaced three defects that turned out to be one: a blank landing page, auto-selected cities, and city-only search. See `adr/0006-recursive-discovery-model.md`.

Knock-on effects:

- **US-4.1 (national category view) is delivered through search.** Searching "pizza" lights only the states where pizza trends and ranks nationally. The separate `/us/{category}` route is no longer needed. **The v2 roadmap item is substantially done** — update the roadmap.
- **The PRD's v2 build order changes.** "National category view" was item 2 of 4; it can be struck, moving occasion curation and the road trip planner forward.

---

## New open question — ranking volume bias (unresolved, consequential)

A flat velocity sort lets big metros dominate on volume alone, which contradicts the product thesis. `packages/engine/rank.js` implements two strategies:

- **raw** — pure velocity. Honest to the thesis, noisy on small samples.
- **confidence-weighted** (recommended default) — dampens velocity by evidence, so a 10x spike off 3 ratings can't beat a 3x spike off 300, while a genuinely surging small-city dish still beats a big-city dish coasting. Confidence *saturates*: past ~50 ratings extra volume buys almost nothing, which is the line between "enough evidence" and "biggest city wins".

Both are tested. **The study must pick one against real data.** Added to the architecture doc's open items and the study protocol's Phase 5 dials.

---

## Resolved — the "39-day magic number"

The architecture doc flagged `39` in the velocity formula as an unexplained constant needing justification. It was never arbitrary: it is `LOOKBACK_DAYS (60) − RECENT_WINDOW_DAYS (21)`. `packages/engine/velocity.js` now derives it, so tuning the recent window can't silently break the relationship. **Close this open item.**

---

## Found — formula drift between prototypes (the reason the engine package exists)

The capture prototype scored three ratings (Mind-blown, Really good, Really good) as **8.2** using a pos/neg counting formula. The documented delight ladder scores the same ratings **7.4**. Two formulas coexisted across five prototypes, quietly disagreeing.

`@hyprmap/engine` is now the single source of truth; every surface imports from it. A test locks the value at 7.4 with a comment recording the drift. **No prototype formula should be trusted over the package.**

---

## Found — SVG map markers need explicit hit areas

City markers on the map rendered as ~24px dots — **below the 44px minimum touch target** the design system mandates. The visible dot is not the touch target. Fixed with an invisible hit circle sized in screen space that recomputes on zoom.

**Design system action:** add a rule — any SVG map marker must carry an explicit hit area; the rendered shape is never the tap target. This would have shipped as a real mobile defect.

---

## Confirmed in implementation

- **768px** is the enforced stacking breakpoint (prototypes previously disagreed at 860/900px). Discovery: map beside panel above, map collapsed above a stacked panel below. Capture: phone-first, 440px column, by design.
- **Dish-name search requires a trigram index**, not a LIKE scan — the product's core query deserves a real index (`db/schema.sql`).
- **Append-only is enforced in the database**, not by convention: a trigger rejects any update that touches anything but the exclusion flags, and rejects deletes outright.

---

## Still open (unchanged, still true)

- Google Places API terms & cost — blocking for **seed data only** (see top entry).
- Delight anchors (10/8/6/2), smoothing (prior 5.5, k 2), and the recent window (21d) are **provisional** pending the study.
- The **"Called it"** promotion (watching → called) has a schema and a UI but **no batch job step yet**. Still unbuilt.
- Six of eight Heat Scout badges have no unlock logic.
- **Colour contrast has never been audited** — gradient-as-text-fill on small numerals is the top AA risk.
- Seed-review tier mapping (Places 1–5 stars → 4-tier delight scale) undefined.
