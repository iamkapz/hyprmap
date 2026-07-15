# Decision changelog — July 2026

What changed in the docs, why, and what it means. Newest first. Entries here are decisions and corrections, not commits.

---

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
