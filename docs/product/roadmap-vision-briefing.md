# Hyprmap — North Star Vision, Roadmap & Executive Briefing

> **Revision note (July 2026):** supersedes the July 8 version. Two corrections: the Google Places gate was re-scoped from *blocks all of Phase 1* to *gates the cold-start seed only* (ADR-0002), moving project status from Yellow to Green; and the national category view moved from a planned v2 build item to **done**, delivered via dish search (ADR-0006).
**Codename:** Spark · **Owner:** Kapil · **Date:** July 8, 2026 · **Sources:** PRD v2, Wireframes v2, Interactive POC, User Stories v1

---

# Part 1 · North Star Vision

## Vision statement

> **Hyprmap is the real-time pulse of every place.** When anyone — traveler or local — wants to know what's genuinely hot *right now*, they open Hyprmap, not Google Maps. We win by ranking the world by **velocity, not volume**: how fast love is arriving at a place, not how much has accumulated over a decade.

## The one-line strategy

Google Maps tells you what has *always* been good. Hyprmap tells you what is *becoming* good — before it peaks, before the line forms. That single inversion (rate of change over absolute count) is the entire product identity and the one thing incumbents structurally cannot surface without cannibalizing their own ranking model.

## North Star Metric

**Weekly sessions that end in a real-world action** (Directions, Save, or Book from a trend card).

Why this metric and not raw traffic:
- It proves **discovery quality** — people only act on trends they believe.
- It proves **behavior change** — browsing is curiosity; a Directions tap is a changed evening.
- It feeds **revenue directly** — affiliate bookings are a subset of card actions.
- It works for **both personas** — travelers book, locals get directions and save.

Supporting input metrics (the tree that feeds the North Star):
| Input metric | Target (PRD) | What it proves |
|---|---|---|
| Homepage → state click-through | 60% | The heat map hooks people |
| Sessions trying 2+ modes | 25% | The product is explorable, not one-shot |
| Card action rate | 15% of sessions | Trends are believable enough to act on |
| Time to first interaction | < 8 sec | Zero-friction entry |
| 7-day return rate | 20% | The local persona is forming a habit |
| Shared-link sessions | 10% of new by day 90 | Organic growth loop exists |

## What we are *not* (guardrails from the PRD)

Not a review platform, not a booking engine, not global at launch, not a native app in v1, not personalized in v1, not LLM-generated insights. These non-goals protect the wedge: every hour spent on them is an hour not spent making the velocity signal trustworthy.

## The strategic fork to resolve

The PRD flags one unresolved identity question: is the long-term wedge **travel planning** (high intent, low frequency, converts to bookings) or **local daily use** (low intent, high frequency, drives retention)? The North Star metric above deliberately works for both, but the *input* metric we optimize first depends on this call. **Recommendation: instrument both through Phase 1–2, decide with data before P1 prioritization** — the phasing below carries the decision point explicitly.

---

# Part 2 · Roadmap

Format: **Now / Next / Later**, aligned to PRD phases, with quarterly framing. Dates avoid false precision — Now is committed, Next is planned, Later is directional.

## Status overview

Phase 0 **Done**. Phase 1 **In progress — build unblocked** (repo live, engine + schema shipped, batch pipeline next). The Google Places API question no longer gates the build: under ADR-0002 first-party ratings are primary, so Places only gates the *cold-start seed*, which runs as a parallel legal track. See the Delivery Plan for milestone-level detail (M1–M6).

## ✅ Done — Phase 0: Interactive prototypes (completed July 2026)

| Item | Outcome |
|---|---|
| Full app prototype | 4 modes, 7 states, map + panel interaction model proven |
| National pizza POC | 21 states, heat map ⇄ leaderboard toggle validated |
| Seattle deep-dive POC | All categories + neighborhood filtering validated |
| PRD v2, wireframes v2, user stories v1 | Requirements, screens, and acceptance criteria documented |

## 🔴 NOW — Phase 1: Real data, three metros (target: Q3 2026)

*Theme: earn trust with real velocity data, honestly labeled.*

| Item | Status | Notes / dependencies |
|---|---|---|
| Resolve Google Places API terms & cost | Parallel legal track | Gates the **cold-start seed only**, not the build (ADR-0002). Official API vs partnership at review-text depth. Resolve before the seed importer, not before Phase 1. |
| Build the batch pipeline on Neon (M1) | **Now — start here** | The velocity engine becomes a running system. No external dependency; first-party data is owned. |
| Read API + live discovery (M2), capture write path (M3) | Next in sequence | Cut the site over to real data; ratings begin flowing into the ledger. |
| First-party seed for the pilot metro | Now | Phoenix (home turf) or Seattle (deep-data). Does not need Places. |
| Velocity scoring — 15-min batch | Not started | Honest interim: batch labeled as such ("updated 15 min ago"), streaming deferred until traffic justifies it. Resolves the 2–5 min SLA question by phasing. |
| Bot / fake-review filtering v1 | Not started | **Load-bearing.** Must be validated *before* recency weighting ships — a recency-weighted algorithm is more exploitable. Exclusions logged for audit. |
| P0 UX on real data: map drill-down, 4 modes, trend cards, responsive | Not started | UX already validated in Phase 0; this is a data swap, not a redesign. |

**Exit criteria:** three metros live on real data, filter exclusion audit passing, time-to-first-interaction < 8 sec on production.

## 🟡 NEXT — Phase 2: Actions & retention (target: Q4 2026)

*Theme: turn browsing into behavior — first revenue signal and the growth loop.*

| Item | Priority | Notes / dependencies |
|---|---|---|
| Card actions: Directions, Save, Book | P1 | Directly feeds the North Star metric. Broken affiliate links degrade to generic search. |
| Affiliate links (OpenTable, Booking.com) | P1 | Program approval runs **in parallel starting now** — non-blocking legal track. |
| City search with autocomplete (<200ms) | P1 | Skip-the-map entry for travelers who know their destination. |
| Save & share deep links | P1 | Share links carry state/city/mode — the organic loop behind the 10% shared-session target. |
| Insight blurbs (curated, templated) | P1 | The differentiator: *why* it's hot. No LLM generation yet. |
| **Decision point: travel vs local wedge** | — | Made here, with Phase 1–2 data, before further P1 sequencing. |

**Exit criteria:** first 50 affiliate-attributed bookings pacing toward the 90-day target; 15% card action rate; 20% 7-day return.

## 🟢 LATER — Phase 3: Scale & v2 (target: H1 2027, directional)

*Theme: widen the funnel only after the engine is trusted.* Build order matters — the four v2 features compete for the same capacity, and each inherits trust from the one before it:

1. **Algorithm refinement** — test both recency-weighting candidates (24–48h heavy vs 7-day blend) against real spike events; pick the one that hits 2–5 min detection without review-bomb false positives. Every other feature inherits trust from this.
2. **National category view** — heat map ⇄ leaderboard, POC already built; mostly an aggregation problem over existing data.
3. **Occasion curation** — quick-pick tiles + free text. **Gated on user research for the 8–10 category taxonomy** (a wrong taxonomy sinks the feature). Tag matching first, semantic search only after the taxonomy proves itself.
4. **Road trip planner** — trending stops in driving order with a max-detour control; P1 upgrade converts detour from miles to minutes.

Also in Later: scale to 10 metros; evaluate a move from the Tier-1 POC stack (Cloudflare + Neon + GitHub Actions) toward production infra only when the triggers in the System Design doc §1.8 fire — not before; groundwork for the business-owner alert surface (P2 — data model only, no build).

## Dependency map (the four gates)

| Dependency | Type | Gates | Owner track | Status |
|---|---|---|---|---|
| Google Places API terms & cost | Legal / Data | Cold-start **seed only** | Legal + Kapil | 🟡 Parallel — resolve before the seed, not before the build |
| Recency-weighting formula | Data science | v2 item 1 (not launch) | DS, needs real data | Owned, sequenced |
| Occasion taxonomy research | Design / Research | v2 item 3 | Design | Owned, sequenced |
| Affiliate program approvals | Legal / BD | Phase 2 revenue | BD | Non-blocking, parallel |

## Capacity note

The roadmap is deliberately serial: one blocking decision, then three metros, then actions, then v2 in strict order. Adding anything to Now or Next requires removing something — the tight P0 list is the speed.

---

# Part 3 · Executive Briefing

**Project:** Hyprmap (Spark) · **Date:** July 2026 (rev.) · **Status: 🟢 Green**

**TL;DR:** Prototype phase is complete and the build has started — repo live on GitHub, scoring engine (26 tests) and database schema shipped, batch pipeline next. The Google Places question, previously believed to block everything, **only gates the optional cold-start seed** (ADR-0002); the build proceeds on owned first-party data.

**Why Green, not Yellow:** the dependency once believed to block Phase 1 was re-scoped — it gates the seed, not the build. Execution is underway with no external blocker on the critical path. The Places terms question remains a real but *parallel* legal track, capped to the seed. The one genuine risk to watch is ranking fairness (volume bias), which is a data-driven decision, not a blocker (see Delivery Plan risk register R1).

**What Hyprmap is:** a real-time discovery product that ranks hotels, dishes, bars, and experiences by **review velocity instead of lifetime volume** — surfacing what's heating up before it peaks. This is the one signal Google Maps structurally does not show.

**Progress:**
- Phase 0 complete: full interactive prototype (4 modes, 7 states) plus two focused POCs — a 21-state national heat-map/leaderboard toggle and a full-depth Seattle deep dive.
- Requirements locked: PRD v2, annotated wireframes, and a traceable user-story set ready for BRD generation.
- Path to first revenue defined: affiliate links targeting 50 bookings within 90 days of Phase 2.

**Risks:**
- **Ranking fairness / volume bias** (top product risk): a flat velocity sort lets high-volume metros dominate, which contradicts the thesis. *Mitigation:* both ranking strategies are built and tested; the pilot's real data picks the winner (Delivery Plan R1, M6).
- **Data access economics** (parallel legal track, not a blocker): Places API terms/cost at review-text depth. *Mitigation:* first-party is primary, so this is capped to the seed; resolve before the seed importer, not before the build.
- **Fake-review manipulation:** a velocity algorithm is more gameable than a volume one. *Mitigation:* bot filtering ships and is validated before recency weighting; all exclusions audited.
- **Latency promise:** 2–5 min trend detection is expensive at low traffic. *Mitigation:* 15-minute batch, honestly labeled, until volume justifies streaming. Accepted trade-off.

**Decisions needed:**
1. Pilot metro choice (Phoenix vs Seattle) — needed to start seeding menu scaffolding. Low-stakes, reversible.
2. Ranking strategy (raw vs confidence-weighted) — deferred to real pilot data, by design (R1).
2. Strategic wedge — travel planning vs local daily use — decided with Phase 1–2 data, before P1 sequencing.

**Next milestones:** batch pipeline live on Neon (M1) → read API + live discovery (M2) → capture write path (M3) → loop closed + instrumented (M4) → single-metro pilot (M5) → study decides ranking + constants (M6). The national category view is **already delivered** via dish search (ADR-0006), not a future build item.

**North Star:** weekly sessions ending in a real-world action (Directions / Save / Book). Success at day 60–90: 1,000 weekly actives, 15% card-action rate, 50 bookings.
