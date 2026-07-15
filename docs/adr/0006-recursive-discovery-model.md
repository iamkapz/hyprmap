# ADR-0006 — Discovery is a recursive geo hierarchy with an independent dish filter

**Status:** Accepted · supersedes part of the PRD's v2 feature list
**Deciders:** Kapil · **Date:** July 2026
**Supersedes:** the `/us/{category}` "national category view" as a separate route (PRD v2 feature #2)

## Context

Three things surfaced while building the discovery site, and they turned out to be one problem.

**The landing page was blank.** The map opened with "Pick a state" and an empty panel — a dead end, and a direct violation of the PRD's own rule that a screen must never hide behind an empty state. A user who lands on Hyprmap and sees nothing has no reason to stay.

**Selecting a state auto-picked its first city.** That silently answered a question the user hadn't asked, hid the rest of the state, and made the city choice feel like a decision the product made *for* them.

**Search only matched cities.** The product's entire promise is *"who has the best carbonara right now"* — a dish-first question. Search that only finds place names answers a different question than the one the product exists to answer.

Fixing them separately would have produced three patches. Fixing them together revealed the actual model.

## Decision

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

## Options considered

1. **Patch each symptom separately** — a default landing city, a "statewide" toggle, a separate dish-search page. Three special cases, three code paths, more surface to keep consistent.
2. **A separate `/us/{category}` route** as the PRD originally scoped, alongside the map. Duplicates ranking logic and creates two ways to ask one question.
3. **Recursive geo + orthogonal dish filter (chosen)** — one rule, applied at every scope, with the dish filter composing freely.

## Consequences

**Positive.** One code path replaced three; the implementation got *smaller* while gaining features — usually the sign a model is right. US-4.1 (national category view) is delivered without building a separate surface, removing a v2 line item. Every level satisfies the PRD's no-dead-ends rule structurally rather than by remembering to add empty states. The model extends cleanly: a future neighbourhood level or occasion filter slots in as another value on an existing axis.

**Negative.** The v2 roadmap item "national category view" is now substantially done, which makes the roadmap wrong until updated. The uniform model means a bug in the shared path shows up at every level at once. And it raises a ranking question that a per-route design would have let us dodge — see below.

**It exposed a real, unresolved problem.** Ranking across scopes is a flat velocity sort, so high-volume metros dominate simply because they are big — a dish with 42,000 NYC reviews outranks a genuinely surging Gilbert dish with 300. For a product whose entire thesis is *velocity, not volume*, that is backwards. `packages/engine/rank.js` now implements two strategies (raw velocity vs confidence-weighted) so the study can settle it with data instead of argument. **This is a live open question, not a solved one.**

## Revisit trigger

If user research shows people expect geography to be a required first step (i.e. the national view is noise rather than a hook), or if the dish filter proves confusing when combined with mode switching, reopen. Also reopen if the study finds neither ranking strategy produces defensible cross-scope rankings — that would mean the recursive model needs per-scope ranking rules rather than one shared rule.
