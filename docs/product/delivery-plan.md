# Hyprmap — Delivery Plan

**Owner:** Kapil · **Codename:** Spark · **Updated:** July 2026 · **Status:** POC build, in motion
**Scope:** From a live repo to a working single-metro POC that proves the velocity thesis on owned data.

> This is the *execution* plan — milestones, exit criteria, and a sequenced backlog. It sits alongside, not on top of, the product user-stories doc (the `US-x.x` stories). Those describe *what the product does*; this describes *what we build next and in what order*.

---

## 1. Where we actually are

An honest snapshot beats an optimistic one. Plans that start from zero when half the foundation exists just waste the foundation.

| Component | Status | Evidence |
|---|---|---|
| Scoring engine (`@hyprmap/engine`) | **Done** | 26 tests passing, zero deps, on `main` |
| Database schema | **Done** | `schema.sql` applies clean; append-only enforced by trigger |
| CI + Git setup | **Done** | Repo live at `iamkapz/hyprmap`; CI verifies schema + trigger on every PR |
| Discovery site | **Prototype** | Runs on inline data; recursive geo + dish search working |
| Capture app (Heat Scout) | **Prototype** | Standalone; not wired to a write API |
| Batch job (`packages/batch/run.js`) | **Scaffold** | Steps 1–8 stubbed in order; schedule deliberately disabled |
| Read/Write API | **Not started** | Contracts specified in the System Design doc §2.5 |
| "Called it" promotion | **Not built** | Schema + UI exist; batch step 7 does not |
| Cold-start seed | **Gated** | Blocked on Places API terms — and *only* this (ADR-0002) |

**The one-line status:** the hard, easy-to-get-wrong parts (scoring correctness, append-only integrity, cost-safe infra decision) are done. What remains is mostly *wiring* — connecting pieces that already exist. That's a good place to be.

---

## 2. Project goals

Outcome-based and measurable. Every milestone below traces to one of these; if a piece of work doesn't, question whether it belongs in the POC.

| # | Goal | How we'll know it's met |
|---|---|---|
| **G1** | Prove the velocity thesis on **real, first-party** data | One metro live; the trending list visibly differs from a lifetime-volume ranking, and that difference is defensible |
| **G2** | Close the **discovery ↔ capture loop** | A "Rate this dish" action on a discovery card flows into the ledger and changes the next batch's scores |
| **G3** | Stay inside the **cost envelope** | Monthly infra spend stays ≈ $0–30 through the POC (Tier 1 stack) |
| **G4** | Instrument the **North Star** | Sessions ending in a real-world action (Directions / Save / Book) are tracked and reportable |
| **G5** | Retire the two **blocking unknowns** with data | Volume-bias ranking chosen from real spikes; Places seed terms resolved or the seed formally dropped |

North Star target (from the PRD, restated so it stays in view): **15% of sessions end in a card action**, **1,000 weekly actives by day 60**.

---

## 3. Milestones

Each milestone has a single objective and a hard **exit criterion** — the definition of done that says "this is finished, move on." No milestone is complete until its exit criterion is demonstrably true.

### M0 — Foundations ✅ **COMPLETE**
**Objective:** A working repo with the scoring core and data integrity proven in CI.
**Exit criterion:** Green CI on `main`; engine tests + schema apply + append-only trigger all verified. — *Met.*

### M1 — Batch pipeline live on Neon
**Objective:** The scaffolded batch job becomes real: it reads the ledger, filters, scores, and writes derived tables against a real database.
**Exit criterion:** A scheduled run against Neon reads new events since a watermark, writes `dish_score` / `place_score` / `geo_score`, is idempotent on re-run, and rolls back cleanly on failure. `batch.yml` schedule re-enabled.
**Delivers:** the engine stops being a library and starts being a system.

### M2 — Read API + live discovery
**Objective:** Serve the derived tables through an API and cut the discovery site over to it.
**Exit criterion:** Discovery site renders national → state → city and dish search entirely from `/v1/*` endpoints, with the inline dataset deleted. Freshness stamp reflects real `computed_at`.
**Delivers:** the front door runs on real data.

### M3 — Capture write path
**Objective:** Real ratings flow from the capture app into the ledger.
**Exit criterion:** `POST /v1/ratings` appends to the ledger; the Heat Scout app submits real ratings; the next batch run scores them. Photos land in R2.
**Delivers:** the owned-data flywheel starts turning.

### M4 — Loop closed + instrumented
**Objective:** Connect the two halves and measure what matters.
**Exit criterion:** A "Rate this dish" action on a discovery card opens the capture flow; North Star events are tracked; the "Called it" promotion (batch step 7) works end-to-end.
**Delivers:** G2 and G4 met — a coherent product, not two prototypes.

### M5 — Single-metro pilot
**Objective:** One metro live on real first-party data, dogfooded.
**Exit criterion:** A chosen metro (Phoenix as home turf, or Seattle as the deep-data pilot) has enough real ratings that the trending list is meaningful, freshness is honest, and it's usable day-to-day.
**Delivers:** G1 — the thesis meets reality.

### M6 — Study & decisions
**Objective:** Turn provisional into decided, using the pilot's real data.
**Exit criterion:** Volume-bias ranking chosen (`rankRaw` vs `rankWeighted`) against real spike events; delight anchors / smoothing / window tuned; WCAG AA contrast audit passed.
**Delivers:** G5 — the engine's placeholders become defensible choices.

**Parallel track — Seed / Legal (gated, off the critical path):** resolve Places API terms, then build the seed importer with enforced retention. Does **not** block M1–M5; first-party data is primary (ADR-0002).

---

## 4. Backlog

Stories under each milestone, with acceptance criteria, relative size, and dependencies. Sizes are **relative complexity for one engineer** (S < M < L < XL), *not* calendar time — see the estimation note in §7.

### Epic A — Batch pipeline (M1)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| BATCH-1 | Provision Neon + wire connection | Schema applied to a Neon project; `.env` + GitHub `DATABASE_URL_DIRECT` secret set; batch connects | S | — |
| BATCH-2 | Watermark + event pull (steps 2–3) | Reads last successful `watermark_to`; selects only `rating_event` since it; no full-table scan | M | BATCH-1 |
| BATCH-3 | Trust filter → flags (step 4) | Calls `engine.applyTrustFilter`; writes `excluded` + reason; never deletes | M | BATCH-2 |
| BATCH-4 | Score + rollups (steps 5–6) | UPSERTs `dish_score`, `place_score`, `geo_score` via engine; only touched dishes rescored | M | BATCH-3 |
| BATCH-5 | Commit + failure semantics (step 8) | One transaction; on throw, rolls back and prior `computed_at` stays put; `batch_run` bookkeeping written | S | BATCH-4 |
| BATCH-6 | Seed fixtures for end-to-end test | A repeatable script loads sample places/dishes/events so the pipeline can be exercised locally | S | BATCH-1 |
| BATCH-7 | Re-enable the schedule | `batch.yml` cron uncommented once a manual run is green; concurrency guard verified | S | BATCH-5 |

### Epic B — Read API (M2)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| API-1 | Workers scaffold + Neon client | Deployed Worker; routes; pooled connection; health check | M | BATCH-1 |
| API-2 | `GET /v1/geo/{scope}` | Serves national/state/city from derived tables via one recursive query (ADR-0006); ordered by precomputed rank | M | API-1, BATCH-4 |
| API-3 | `GET /v1/dishes?q=` | Trigram search on `dish.name` joined to `dish_score`; the core "best carbonara" query | M | API-1, BATCH-4 |
| API-4 | Edge rate limiting | Abusive clients rejected at the Worker before touching the DB | S | API-1 |
| API-5 | Contract tests | Each endpoint has a test asserting shape + a known fixture result | S | API-2, API-3 |

### Epic C — Live discovery (M2)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| WEB-1 | Replace inline data with API | Discovery site fetches `/v1/geo`; inline `DATA` object deleted | M | API-2 |
| WEB-2 | Wire dish search to API | Search calls `/v1/dishes`; map lights only matching states | S | API-3 |
| WEB-3 | Real freshness | "updated N min ago" derives from `computed_at`, not a hard-coded string | S | API-2 |
| WEB-4 | Honest states on live data | Loading, empty ("coverage gap, not a verdict"), and error states all real | S | WEB-1 |

### Epic D — Capture write path (M3)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| CAP-1 | `POST /v1/ratings` | Appends one `rating_event`; validates tier; returns updated score + hp | M | API-1 |
| CAP-2 | Capture app posts real ratings | Heat Scout submits to the API; two-tap flow intact | M | CAP-1 |
| CAP-3 | Sessions without login | Session-scoped ratings; `player_id` nullable, unused in v1 | S | CAP-1 |
| CAP-4 | Photo upload to R2 | Dish photos stored in R2; URL on the event | M | API-1 |

### Epic E — Close the loop + instrument (M4)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| LOOP-1 | "Rate this dish" from discovery | A card action opens the capture flow for that dish | M | WEB-1, CAP-2 |
| LOOP-2 | North Star instrumentation | Directions / Save / Book emit tracked events; session-action rate is queryable | M | WEB-1 |
| LOOP-3 | "Called it" promotion (batch step 7) | Batch promotes `watching → called` when a watched dish goes hot; the long-standing gap closed | M | BATCH-4 |
| LOOP-4 | Minimal analytics | Queries over `batch_run` + action events give freshness, exclusion rate, action rate | S | LOOP-2 |

### Epic F — Metro pilot (M5)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| PILOT-1 | Choose the pilot metro | Decision recorded with rationale (Phoenix vs Seattle) | S | — |
| PILOT-2 | Seed the menu scaffolding | Merchant-claimed / crowd dishes exist for the metro so ratings have targets | M | PILOT-1 |
| PILOT-3 | Dogfood + gather ratings | Real ratings accumulate; trending list becomes meaningful | L | M4, PILOT-2 |
| PILOT-4 | Prod freshness/observability | Freshness honest in prod; a broken batch is visible, not silent | S | BATCH-7 |

### Epic G — Study & decisions (M6, parallel once pilot data exists)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| STUDY-1 | Decide the ranking strategy | `rankRaw` vs `rankWeighted` evaluated against real spikes; one chosen with evidence | L | PILOT-3 |
| STUDY-2 | Tune provisional constants | Delight anchors, smoothing, 21-day window revisited against real distribution | M | PILOT-3 |
| STUDY-3 | WCAG AA contrast audit | Gradient-as-text-fill on small numerals checked and fixed — the known top risk | S | — |
| STUDY-4 | Seed tier mapping | Places 1–5★ → 4-tier delight mapping defined (needed before any seed) | S | — |

### Parallel — Seed / Legal (gated)

| ID | Story | Acceptance criteria | Size | Depends on |
|---|---|---|---|---|
| SEED-1 | Resolve Places API terms | ToS + cost answered at the depth 3 metros need, or the seed formally dropped | — | external |
| SEED-2 | Seed importer + purge | Imports with `retention_expires_at` enforced; scheduled purge honors it | M | SEED-1, STUDY-4 |

**Deferred to post-POC (P2):** the other 6 Heat Scout badges, personalization, native apps, additional metros, and the Tier 2 infra migration (triggered by the conditions in the System Design doc §1.8).

---

## 5. Critical path & sequencing

The spine — each unblocks the next:

```
BATCH-1 → BATCH-2 → BATCH-3 → BATCH-4 → BATCH-5 → BATCH-7   (M1)
                                     ↓
                          API-1 → API-2 → WEB-1            (M2)
                                     ↓
                          CAP-1 → CAP-2                    (M3)
                                     ↓
                          LOOP-1 + LOOP-2 + LOOP-3         (M4)
                                     ↓
                          PILOT-3  →  STUDY-1              (M5 → M6)
```

**What runs in parallel** (not on the spine — pick these up in the gaps):
- **STUDY-3** (contrast audit) — no dependencies; do it early, it's cheap and it's a real accessibility risk.
- **STUDY-4** (seed tier mapping) and the whole **Seed/Legal** track — parallel, gated, off the critical path.
- **API-3 / WEB-2** (dish search) — parallel to the geo path once API-1 exists.
- **CAP-4** (photos) — parallel to the core write path.

**The single most important sequencing fact:** none of M1–M5 needs Google Places. First-party data is primary, so the legal track runs *beside* the build, never in front of it. The project has spent time treating a gate as blocking that only ever blocked the seed.

---

## 6. Risk register

The open questions from the docs, restated as risks a PM tracks — because an unowned risk is just a surprise waiting to happen.

| ID | Risk | Impact | Likelihood | Mitigation | Trigger to act |
|---|---|---|---|---|---|
| R1 | Neither ranking strategy gives defensible cross-scope results | **High** | Medium | Both implemented + tested; STUDY-1 decides on real data | Pilot data exists |
| R2 | Provisional constants are wrong | Medium | Medium | Isolated in the engine — a one-file change; STUDY-2 | Real tier distribution visible |
| R3 | Contrast fails WCAG AA | Medium | Medium-High | STUDY-3 early; it's cheap and independent | Now — no reason to wait |
| R4 | GitHub cron delayed (not an SLA) | Low (POC) | High | Honest "updated N min ago" label; Tier 2 trigger defined | Freshness must become a promise |
| R5 | Trust filter beaten by real-device brigading | Medium | Medium | Audit trail over prevention; validate filter before recency weighting ships | Before recency weighting |
| R6 | Places terms block the seed | Medium | Medium | First-party is primary (ADR-0002); seed is optional cold-start | If seed becomes necessary for coverage |
| R7 | Cold-start: empty data kills first impressions | Medium | High | Capture app + honest "coming soon"; seed as backup | At metro launch |
| R8 | Solo-engineer bus factor | Medium | — | **Reduced** — repo now on GitHub, docs versioned with code | Ongoing |

---

## 7. Definition of Done & estimation note

**Global Definition of Done** (every story, not just the milestone):
- Code merged to `main` via PR; CI green.
- If a scoring constant changed: the affected test asserts the *new* promise, and `CHANGELOG.md` records why.
- If the schema changed: it applies cleanly (CI proves it).
- If an architectural decision changed: an ADR is added or superseded.
- Honest gaps named in the PR — what it does *not* do that a reader might assume.

**On estimates:** sizes here are relative complexity, deliberately **not** calendar dates. Turning them into a dated plan needs one input only I don't have — your realistic weekly capacity on this (hours/week, and whether it's solo). Give me that and this converts cleanly into a Now / Next / Later timeline or a dated milestone chart. Fake dates would be worse than none.

---

## 8. Running this in GitHub

The repo is live, so the plan should live where the work happens — not in a doc that drifts:

1. **Milestones** → create M1–M6 as GitHub Milestones.
2. **Epics** → labels (`epic:batch`, `epic:api`, …) or a tracking issue each.
3. **Stories** → one issue per backlog row, assigned to its milestone, sized with a label.
4. **Board** → a Projects board with columns Backlog → Ready → In progress → In review → Done, so the critical path in §5 becomes a visible flow.

This backlog is structured to drop straight into that model — every story already has an ID, a milestone, a size, and its dependencies.
