# Hyprmap — Architecture Decision Records
**Codename:** Spark · **Status of set:** Accepted (v1) · **Records:** ADR-0001 through ADR-0006 · **Date:** July 2026
Conventionally these live one-per-file under `/docs/adr/`. They're combined here for review; split on the way into the repo.

Each record uses the standard shape: **Context** (the forces), **Decision** (what we chose), **Options considered**, **Consequences** (including the downsides we're accepting), and a **Revisit trigger** (what would make us reopen it).

---

## ADR-0001 — Batch scoring first; defer streaming infrastructure
**Status:** Accepted · **Deciders:** Kapil · **Date:** July 2026

### Context
The velocity engine has to detect a trend spike and surface it quickly — the PRD names a 2–5 minute target at scale. The team has deep streaming expertise (Kafka, Flink, Redis sorted sets), which makes real-time infrastructure tempting to reach for immediately. But Phase 1 is three metros at low traffic, where streaming infrastructure is expensive to run, complex to operate, and hard to justify against actual load. The PRD already states the principle: batch before streaming, don't over-engineer the v1 pipeline.

### Decision
A scheduled batch job recomputes velocity and dish scores every 15 minutes. Data freshness is labeled honestly in the UI ("updated 15 minutes ago") rather than implying real-time. Streaming infrastructure is deferred until real traffic and cost data prove it's needed.

### Options considered
1. **Real-time streaming from day one** (Kafka + Flink) — meets the 2–5 min target immediately, but high fixed cost and operational burden at zero-to-low traffic.
2. **15-minute batch** (chosen) — near-zero fixed cost, simple to operate, fast to ship, honest about latency.
3. **Hybrid** (batch now, streaming path pre-built) — hedges, but pays complexity cost up front for a capability not yet needed.

### Consequences
Positive: fixed cost stays near zero at low traffic; the pipeline is simple to reason about and quick to ship; honest freshness labeling protects user trust. Negative: not true real-time — spikes shorter than the batch interval are missed, which is acceptable at current volume; a later migration to streaming is non-trivial, but we're deferring that cost deliberately rather than paying it speculatively.

### Revisit trigger
When traffic and cost data show that the 15-minute batch can no longer meet the latency target affordably — i.e., volume justifies the streaming spend. This is the Phase 3 "evaluate true streaming infra against actual traffic" checkpoint.

---

## ADR-0002 — First-party ratings as the primary data source
**Status:** Accepted · **Deciders:** Kapil · **Date:** July 2026

### Context
The entire product ranks by velocity, which requires an owned, timestamped stream of signals. Third-party review data (Google, Yelp) cannot be legally stored or re-displayed at the depth the product needs — the platforms' terms prohibit caching review content, and scraping to bypass that violates their terms and raises copyright exposure. First-party dish ratings, by contrast, are owned outright: no terms-of-service gate, no licensing dependency, and no external party who can revoke the supply. They are also the one signal source competitors structurally cannot copy, because no incumbent is built on velocity. The tradeoff is cold-start: a first-party dataset is empty on day one.

### Decision
The owned event ledger — the stream of first-party dish-rating events — is the primary data source and the core of the system. Third-party review data is used only as a metered seed to solve cold-start, and the architecture is designed to wean off it as first-party density grows.

### Options considered
1. **Third-party data as the foundation** — fastest coverage, but legally fragile, revocable, and non-defensible.
2. **First-party only** (chosen core) — durable and legal, but faces a hard cold-start with no seed.
3. **Hybrid: third-party seed → first-party primary** (chosen overall) — legal in-session seed data gives something to rate on day one; owned ratings accrue on top and become the primary signal as they densify.

### Consequences
Positive: legal safety, full data ownership, velocity-native timestamps, and a defensible moat; owned data also reduces the expensive per-call third-party API dependency over time. Negative: the cold-start problem is real and must be managed by concentrating density (one city / one category to critical mass rather than thin national coverage); first-party data is more manipulable than aggregated third-party data, which makes the trust layer load-bearing (heuristics-first anti-gaming: account age, location plausibility, per-account rate caps, burst detection); and the whole strategy depends on the capture app succeeding at generating volume.

### Revisit trigger
If the capture app fails to reach self-sustaining rating density in a pilot city within the validation window, reconsider the balance between first-party and licensed third-party data.

---

## ADR-0003 — Menu data from merchant-claimed and licensed feeds, never scraped
**Status:** Accepted · **Deciders:** Kapil · **Date:** July 2026

### Context
Dish-level rating needs a structured menu as its scaffold: tapping a real menu item gives a clean, consistent dish identity and keeps a review to two taps, where free-typing the dish name would be slow and would produce dirty, unaggregatable data. No sanctioned API reliably exposes full structured menus — Google Places doesn't, and Yelp's Fusion API doesn't surface its "Popular Dishes" data. The tempting sources (delivery-app and review-site menu pages) are the same scraping-and-terms trap as review data.

### Decision
Menu data is sourced, in priority order, from: (1) merchant-claimed listings — owned, accurate, self-updating, and doubling as the B2B entry point; (2) licensed menu-data providers for day-one seed coverage; (3) crowd-added items as a fallback. Menus are never scraped. The menu layer is source-abstracted behind a single interface so the source can be swapped without touching anything downstream.

### Options considered
1. **Scrape delivery/review sites** — fast and free, but violates terms, is revocable, and builds the product on someone else's land.
2. **Licensed provider only** — clean but has cost and coverage limits, and misses the B2B upside.
3. **Merchant + licensed + crowd hybrid** (chosen) — legal, accurate, self-updating, and turns menu upkeep into a merchant-relationship asset.

### Consequences
Positive: legal and accurate menu data; the merchant path opens the owner-facing B2B surface the PRD flagged as future; the swappable source keeps engineering flexible. Negative: a coverage gap before merchants claim their listings, mitigated by the licensed seed and crowd fallback; merchant acquisition is a go-to-market cost, not a free lunch; and crowd-added menu data needs moderation to stay clean.

### Revisit trigger
If licensed menu coverage proves too expensive or too thin for the launch metros, and merchant claim rates are slow, reconsider the seed-source mix (e.g., a heavier crowd-sourcing push with stronger moderation).

---

## ADR-0004 — Ratings captured on a 4-tier delight scale, decoupled from computed heat
**Status:** Accepted · **Deciders:** Kapil · **Date:** July 2026

### Context
The rating input has to do three things at once: be fast (a complete review in under four taps), produce clean gradable data, and fit a product whose whole purpose is surfacing standouts. An earlier design used a single 🔥 as the top rating, which conflated two different things — how *good* a dish is (delight) and how *fast* love for it is arriving (velocity/heat). Because people come to the product to find standouts rather than to catalog mediocre dishes, more resolution belongs at the top of the scale than at the bottom.

### Decision
Delight is captured on a four-tier, top-weighted ladder: 🤯 Mind-blown, 😄 Really good, 🙂 Solid, 😕 Not for me. Each tier maps to a point value (10 / 8 / 6 / 2), aggregated as an average smoothed toward a neutral prior so a single glowing rating cannot mint a perfect score. Heat is a *separate, computed* axis — derived from the rate at which ratings arrive — and gets its own visual language (the 🔥 badge), never mixed into the rating vocabulary. Every emoji is paired with a word label for unambiguous reading. The specific anchor points and smoothing strength are provisional, to be validated by the feasibility study.

### Options considered
1. **Binary like / dislike** — fastest and cleanest, but no gradation, so it can't distinguish "good" from "unforgettable."
2. **5-star** — familiar but slow, prone to positive skew, and it re-inherits the "delight vs. heat" confusion.
3. **3-tier** — fast, but too blunt to capture the standout signal a trend product wants.
4. **4-tier top-weighted delight, decoupled from heat** (chosen) — fast, gradable, and structurally aligned with hunting standouts.

### Consequences
Positive: fast and clean capture; delight and heat are cleanly separated, which fixes the earlier conflation and lets the same dish be rated "really good" yet still earn a heat badge when ratings surge; top-weighting matches how people actually use the product; and one tap still equals a complete review, preserving the sub-four-tap goal. Negative: a graded scale requires weighted scoring whose anchor points and smoothing must be validated with real data (the study owns this); a top-heavy scale risks a positive ceiling where everything clusters in the top two tiers and ranking discrimination is lost, so the tier distribution must be monitored as a live metric; and four tiers carry slightly more cognitive load than a binary, a cost accepted for the gain in data quality.

### Revisit trigger
If the study finds the anchor points or smoothing produce poorly-discriminating rankings, or if the live tier distribution shows a positive ceiling (most ratings landing in the top two tiers), revise the scale — recalibrate anchors, adjust smoothing, or reconsider the number of tiers.

---

## ADR-0005 — A lightweight first-party rating layer, superseding the "not a review platform" non-goal
**Status:** Accepted · supersedes a PRD non-goal · **Deciders:** Kapil · **Date:** July 2026
**Supersedes:** the PRD non-goal "Not a review platform — users don't write reviews here"

### Context
The PRD lists "not a review platform" as an explicit non-goal: Hyprmap consumes and ranks existing review data, and users don't contribute. That was correct given the PRD's original assumption — that third-party review data would be the foundation. ADR-0002 then changed that assumption entirely: first-party ratings became the *primary* data source, which by definition requires users to contribute a signal. The two statements now contradict each other, and a contradiction left in the docs becomes a contradiction someone builds against.

The tension is real but resolvable, because "write a review" and "give a two-tap signal" are not the same act. A review platform asks for prose, photos, star breakdowns, and moderation of user-generated text. What ADR-0002 needs is a single tap on a delight tier — closer to a reaction than a review.

### Decision
Hyprmap captures a **lightweight first-party rating** — the four-tier delight tap of ADR-0004, optionally a tag and a photo — and nothing more. This supersedes the "not a review platform" non-goal, which is replaced with a sharper one: **Hyprmap is not a place to write prose reviews.** No review text, no comment threads, no long-form user-generated content to moderate. The two-tap signal is the product; the review platform remains explicitly out of scope.

### Options considered
1. **Keep the non-goal, drop first-party ratings** — internally consistent, but guts ADR-0002 and the entire defensibility argument with it.
2. **Silently ignore the contradiction** — the worst option; the docs stay wrong and someone eventually builds to the wrong one.
3. **Supersede the non-goal with a narrower one** (chosen) — keeps the useful guardrail (no prose reviews, no moderation burden) while allowing the two-tap signal ADR-0002 requires.

### Consequences
Positive: the doc set becomes internally consistent; the useful half of the original non-goal (no UGC-text moderation load, no liability for user-written content) is preserved and made explicit; the boundary between "signal" and "review" is now written down, which will settle future scope arguments. Negative: the line between a rich two-tap rating (tier + tag + photo) and a lightweight review is a judgment call that will need defending as features are proposed — every "just let them add a short note" request is a step back toward the platform we're declining to build.

### Revisit trigger
If user research shows the two-tap signal is too thin to be trustworthy without context — i.e., users don't believe a ranking built on taps alone — reconsider how much structured context (beyond tier + tag + photo) a rating can carry before it becomes a review in all but name.

---

## ADR-0006 — Discovery is a recursive geo hierarchy with an independent dish filter

**Status:** Accepted · supersedes part of the PRD's v2 feature list
**Deciders:** Kapil · **Date:** July 2026
**Supersedes:** the `/us/{category}` "national category view" as a separate route (PRD v2 feature #2)

### Context

Three things surfaced while building the discovery site, and they turned out to be one problem.

**The landing page was blank.** The map opened with "Pick a state" and an empty panel — a dead end, and a direct violation of the PRD's own rule that a screen must never hide behind an empty state. A user who lands on Hyprmap and sees nothing has no reason to stay.

**Selecting a state auto-picked its first city.** That silently answered a question the user hadn't asked, hid the rest of the state, and made the city choice feel like a decision the product made *for* them.

**Search only matched cities.** The product's entire promise is *"who has the best carbonara right now"* — a dish-first question. Search that only finds place names answers a different question than the one the product exists to answer.

Fixing them separately would have produced three patches. Fixing them together revealed the actual model.

### Decision

Discovery has **two independent axes**, and any combination of them is valid:

- **GEO**: `null` (national) → state → city
- **DISH**: `null` (all dishes in the mode) → a searched dish or category

Every level answers the *same* question — **"what's hottest here?"** — over a wider or narrower scope. Geography is optional *narrowing*, never a prerequisite. `"Best carbonara in Arizona"` is simply `DISH=carbonara + GEO=AZ`, resolved by one code path rather than a special case.

Consequences of that framing:

1. **No level is ever blank.** National lands on the country's hottest; a state shows statewide best; a city shows city best.
2. **Nothing is auto-selected.** Chips mirror the hierarchy uniformly: `◎ All of the US` + hot states → `◎ All of Arizona` + cities.
3. **Dish search is a filter, not a route.** It composes with whatever geography is active and survives geo changes; clearing it preserves geography.
4. **The national category view is delivered by search**, not by a separate `/us/{category}` page. Searching "pizza" lights only the states where pizza is trending and ranks results nationally — which *is* US-4.1.
5. **Search is cross-mode.** Searching "canon" while browsing Dishes switches to Bars and finds it. Users search for a *thing*; they should not need to know which tab it lives under.

### Options considered

1. **Patch each symptom separately** — a default landing city, a "statewide" toggle, a separate dish-search page. Three special cases, three code paths, more surface to keep consistent.
2. **A separate `/us/{category}` route** as the PRD originally scoped, alongside the map. Duplicates ranking logic and creates two ways to ask one question.
3. **Recursive geo + orthogonal dish filter (chosen)** — one rule, applied at every scope, with the dish filter composing freely.

### Consequences

**Positive.** One code path replaced three; the implementation got *smaller* while gaining features — usually the sign a model is right. US-4.1 (national category view) is delivered without building a separate surface, removing a v2 line item. Every level satisfies the PRD's no-dead-ends rule structurally rather than by remembering to add empty states. The model extends cleanly: a future neighbourhood level or occasion filter slots in as another value on an existing axis.

**Negative.** The v2 roadmap item "national category view" is now substantially done, which makes the roadmap wrong until updated. The uniform model means a bug in the shared path shows up at every level at once. And it raises a ranking question that a per-route design would have let us dodge — see below.

**It exposed a real, unresolved problem.** Ranking across scopes is a flat velocity sort, so high-volume metros dominate simply because they are big — a dish with 42,000 NYC reviews outranks a genuinely surging Gilbert dish with 300. For a product whose entire thesis is *velocity, not volume*, that is backwards. `packages/engine/rank.js` now implements two strategies (raw velocity vs confidence-weighted) so the study can settle it with data instead of argument. **This is a live open question, not a solved one.**

### Revisit trigger

If user research shows people expect geography to be a required first step (i.e. the national view is noise rather than a hook), or if the dish filter proves confusing when combined with mode switching, reopen. Also reopen if the study finds neither ranking strategy produces defensible cross-scope rankings — that would mean the recursive model needs per-scope ranking rules rather than one shared rule.
