# Hyprmap — User Stories
**Codename:** Spark · **Source docs:** PRD v2 (July 7, 2026), Wireframes v2, Interactive POC · **Purpose:** Input for the Business Requirements Document (BRD)
**Domain:** hyprmap.com · **Status:** Draft v1

---

## How this document is organized

Stories are grouped into **epics** that map 1:1 to the PRD requirements and wireframe screens, so the BRD can trace every business requirement back to a user need. Each story follows the standard format — *As a [user type], I want [capability] so that [benefit]* — with acceptance criteria written in Given/When/Then form.

**Personas** (from PRD §04):
- **Traveler** — planning a trip; highest intent, converts to affiliate bookings
- **Local** — staying plugged into their own city; drives retention
- **Business owner** — future B2B persona; informs architecture now, not built in v1

**Priority key:** P0 = launch-blocking · P1 = fast follow · P2 = deferred (architectural insurance)

---

## Epic 1 — Interactive US Map & State Drill-Down (P0)
*Maps to: PRD requirement "Interactive US map" · Wireframe Screen 01 · POC heat map*

### US-1.1 · Explore the national heat map
**As a** traveler, **I want** to see a US map where each state's color intensity reflects trend velocity **so that** I can spot where things are heating up before clicking anything.

- Given the map has loaded for a category, when I look at the map, then each state with data is filled along the heat gradient (cool → amber → orange → pink) based on its velocity score.
- Given a state has no data yet, when I view the map, then it renders in the neutral "cold" color and is visually distinct from low-scoring states.
- Given I hover over a state, when the tooltip appears, then it shows the state name and heat score (e.g., "New York · 98% heat · click to explore").

### US-1.2 · Drill into a state
**As a** traveler, **I want** to click a state and see its top trending spots **so that** I can go from national overview to specific places without losing context.

- Given I click a state with data, when the panel updates, then it shows the state name, breadcrumb (United States › State), city chips, insight blurb, and ranked trend cards.
- Given I click a state with no data, when the panel updates, then it shows an honest "coming soon" state — never a blank screen or an error.
- Given a state is selected, when I look at the map, then that state has a visible selected outline.

### US-1.3 · Switch between cities within a state
**As a** local, **I want** to switch between cities in my state using chips **so that** I can check what's hot in my city specifically.

- Given a state with multiple cities is selected, when the panel loads, then the first city is selected by default and its list is shown.
- Given I tap a different city chip, when the list refreshes, then the ranked cards update to that city without resetting the selected state or category.

### US-1.4 · Recover from an empty selection
**As a** first-time visitor, **I want** clear guidance when nothing is selected **so that** I know what to do next instead of staring at a blank panel.

- Given nothing is selected, when I view the panel, then I see an empty state explaining that hotter states glow pink and inviting me to click one.

---

## Epic 2 — Velocity Scoring & Trend Cards (P0)
*Maps to: PRD requirements "Velocity scoring engine" and "Trend cards" · POC card design*

### US-2.1 · See why a place is ranked where it is
**As a** traveler, **I want** each spot's trend strength shown visually **so that** I can tell a barely-rising place from one that's on fire without reading numbers.

- Given a trend card renders, when I scan it, then I see: rank, name, meta line, star rating, review count, a velocity bar filled to the velocity %, and a badge (🔥 Trending / 📈 Rising / New).
- Given two cards with different velocities, when I compare them, then the higher-velocity bar is visibly longer and the gradient reads hotter.

### US-2.2 · Trust that trends are fresh
**As a** local, **I want** trends to reflect what's spiking right now, not lifetime popularity **so that** I discover places before they peak and get crowded.

- Given a place's review velocity spikes vs. its own 30-day baseline, when the scoring job runs, then the place surfaces within the target window (2–5 min at scale; honestly labeled 15-min batch in Phase 1).
- Given a place always has high absolute volume but flat velocity, when rankings compute, then it does **not** outrank a lower-volume place with a genuine spike. (Rate of change, never absolute count.)
- Given the panel is showing results, when I check the subtitle, then it displays data freshness (e.g., "updated 2 min ago").

### US-2.3 · Be protected from fake trends
**As a** traveler, **I want** manipulated review bursts filtered out **so that** I'm not sent to a place that gamed the algorithm.

- Given a burst of reviews from clustered new accounts, posted in a tight window, with near-identical text, when scoring runs, then those reviews are excluded from the velocity calculation.
- Given reviews are excluded, when auditing, then every exclusion is logged with a reason. *(Non-user-facing but load-bearing — the PRD requires filter quality validated before recency weighting ships.)*

---

## Epic 3 — Category Modes (P0)
*Maps to: PRD requirement "Four modes: Hotels, Dishes, Bars, Experiences" · Wireframe Screen 02*

### US-3.1 · Switch category without losing my place
**As a** traveler, **I want** to flip between Hotels, Dishes, Bars, and Experiences **so that** I can plan a whole evening in one place I've already narrowed down.

- Given I have Seattle selected in Dishes mode, when I switch to Bars, then Seattle stays selected and the list reloads with Seattle's trending bars. Context never resets.
- Given I switch mode while a state is selected that has no data in the new mode, when the panel updates, then I see the honest empty/coming-soon state, not stale data from the previous mode.
- Given a mode switch, when the map repaints, then state heat colors update to that mode's scores.

---

## Epic 4 — National Category View: Heat Map ⇄ Leaderboard (v2, POC validated)
*Maps to: PRD v2 feature #2 · Wireframe Screen 01 · POC toggle*

### US-4.1 · Answer "where's the best pizza in the US right now?"
**As a** traveler, **I want** one category shown across the whole country **so that** I can decide where to go based on what's trending, not just where I already planned to be.

- Given I open a national category view (e.g., /us/pizza), when the page loads, then all covered states render heat-colored for that single category (POC validated across 21 states).

### US-4.2 · Toggle between spatial and ranked views
**As a** traveler, **I want** to flip between the heat map and a leaderboard **so that** I can use whichever mental model suits me — geography or exact ranking.

- Given I'm on the heat map, when I tap "Leaderboard," then the same data renders as a ranked national list (rank, spot, state, score) with top 3 visually highlighted.
- Given I click a leaderboard row, when the view changes, then I jump back to the map with that state selected and its panel open. *(The toggle is the thesis — POC exists to test which model users prefer.)*

---

## Epic 5 — Insight Blurbs (P1)
*Maps to: PRD requirement "Insight blurbs" · Wireframe Screen 02 annotation 3*

### US-5.1 · Understand *why* something is trending
**As a** traveler, **I want** a one-to-two sentence explanation of why a place or city is hot **so that** I can trust the ranking instead of treating it as arbitrary.

- Given an active city/mode combination, when the panel renders, then an insight strip appears (e.g., "Birria ramen is up 340% in mentions this week after a viral food-tour video").
- Given no curated insight exists for a combination, when the panel renders, then the strip is hidden — never a generic filler sentence.
- Constraint (PRD non-goal): blurbs are **templated and curated**, not LLM-generated, until hallucination risk is evaluated.

---

## Epic 6 — Occasion Curation (v2)
*Maps to: PRD v2 feature #3 · Wireframe Screen 03*

### US-6.1 · Search by intent, not category
**As a** local, **I want** quick-pick occasion tiles (Date Night, Cozy Cafe, With Friends…) **so that** I can find the right place for tonight's plan the way I actually think about it.

- Given the occasion screen loads, when I view it, then 8–10 launch tiles are shown. *(The exact taxonomy is a blocking open question in the PRD — requires user research, not internal guessing.)*
- Given I pick a tile, when results render, then each result includes a "why it fits" line (e.g., "quiet · candlelit · walkable").

### US-6.2 · Type what I want in my own words
**As a** power user, **I want** free-text occasion search **so that** I'm not limited to the preset tiles.

- Given I type "cozy cafe to catch up with a friend," when tag matching finds results, then matching spots render with fit explanations.
- Given no tags match my query, when results render, then I see the city's top trending spots with an honest note that no exact match was found — **never zero results**.
- Constraint: tag-matching first; semantic search deferred until the taxonomy proves itself.

---

## Epic 7 — Road Trip Planner (v2)
*Maps to: PRD v2 feature #4 · Wireframe Screen 04*

### US-7.1 · Plan a food road trip
**As a** traveler, **I want** to enter a start and end city and get trending stops along the route **so that** my drive doubles as a food tour.

- Given I enter start "Seattle" and end "Portland" and tap Generate, when the plan renders, then 3–6 trending stops appear **in driving order** — never sorted by score. A ranked list you can't drive is useless.

### US-7.2 · Keep detours realistic
**As a** traveler, **I want** to set a maximum detour **so that** the plan doesn't send me 90 minutes off-route for a sandwich.

- Given the detour slider is set to 10 miles, when the plan generates, then no stop requires a detour beyond that budget.
- P1 upgrade: detour expressed in **extra minutes** instead of miles, since time is how people actually feel detours.

### US-7.3 · Know when the data is thin
**As a** traveler, **I want** the plan to admit coverage gaps **so that** I don't mistake missing data for "nothing good here."

- Given a route stretch has no trend coverage, when the plan renders, then a warning appears (e.g., "sparse data between stops 2 and 3, plan may have gaps"). Data gaps are acknowledged, not hidden.

---

## Epic 8 — Search, Save & Share (P1)
*Maps to: PRD requirements "Search with autocomplete" and "Save and share"*

### US-8.1 · Jump straight to a city
**As a** traveler, **I want** city search with autocomplete **so that** I can skip the map when I already know where I'm going.

- Given I type 2+ characters, when suggestions load, then matching cities return in under 200ms.
- Given I select a suggestion, when navigation occurs, then I deep-link directly into that city's view.

### US-8.2 · Save spots for later
**As a** local, **I want** to save spots **so that** I can build a shortlist across sessions.

- Given I save a spot, when I return in a later session, then my saved items persist.

### US-8.3 · Share a view with friends
**As a** local, **I want** to share a link to exactly what I'm looking at **so that** my friends open the same state/city/mode and we can coordinate plans.

- Given I tap Share, when the link is generated, then it deep-links to the current state, city, and mode (e.g., hyprmap.com/seattle in Bars mode).
- Business relevance: shared-link sessions are a tracked growth metric (10% of new sessions by day 90).

---

## Epic 9 — Card Actions & Affiliate Revenue (P1)
*Maps to: PRD requirement "Affiliate booking links" · Goals: 15% card action rate, 50 bookings in 90 days*

### US-9.1 · Act on a discovery
**As a** traveler, **I want** Directions, Save, and Book actions on each card **so that** discovery turns into a real-world plan in one tap.

- Given a card with a bookable partner, when I tap Book, then I'm deep-linked to OpenTable/Booking.com with tracking parameters attached.
- Given a partner link is broken, when I tap it, then it degrades gracefully to a generic search — never a dead end.
- Constraint (PRD non-goal): Hyprmap is **not a booking engine** — no payments, no held reservations, no liability.

---

## Epic 10 — Responsive / Mobile Web (P0)
*Maps to: PRD requirement "Responsive layout" · Wireframe Screen 05*

### US-10.1 · Use everything one-handed on my phone
**As a** mobile visitor, **I want** the full experience on responsive web **so that** I can check trends on the go without installing anything.

- Given a viewport under 768px, when the page renders, then the map collapses above the stacked list — it collapses rather than shrinking to uselessness.
- Given any interactive element, when measured, then touch targets are **44px minimum**.
- Constraint (PRD non-goal): no native app in v1; native only after web traction is proven.

---

## Epic 11 — Business Owner (P2 — informs architecture only)
*Maps to: PRD persona §04 · Explicitly deferred*

### US-11.1 · Know when my spot starts trending *(future)*
**As a** business owner, **I want** an alert when my place starts trending — or when negative reviews spike — **so that** I can respond in the moment.

- Not built in v1. Documented so data-model decisions (per-place velocity history, alert thresholds) don't foreclose it later.

---

## Cross-cutting / edge-case stories

### US-X.1 · Honest empty states everywhere
**As any** user, **I want** every dead end to explain itself and suggest a next step **so that** I never hit a silent blank screen. *(PRD: "A POC that hides its gaps produces false confidence.")*

### US-X.2 · Comfortable in any lighting
**As any** user, **I want** the app to respect my system light/dark preference with a manual toggle **so that** it's readable day or night. *(Implemented in POC and wireframes; heat gradient adjusts per theme.)*

### US-X.3 · Reduced motion respected
**As a** motion-sensitive user, **I want** animations disabled when my OS requests reduced motion **so that** pulses and transitions don't cause discomfort. *(Already honored via `prefers-reduced-motion` in all three prototypes.)*

---

## Traceability to success metrics (for the BRD)

| Metric (PRD §08) | Target | Stories that drive it |
|---|---|---|
| Homepage visitors clicking into a state | 60% | US-1.1, US-1.2, US-1.4 |
| Sessions trying more than one mode | 25% | US-3.1 |
| Sessions with a card action | 15% | US-9.1 |
| Median time to first interaction | < 8 sec | US-1.1, US-8.1, US-10.1 |
| Weekly actives by day 60 | 1,000 | Epics 1–3, 10 |
| Affiliate bookings by day 90 | 50 | US-9.1 |
| 7-day return rate | 20% | US-8.2, US-5.1 (local persona) |
| New sessions via shared links by day 90 | 10% | US-8.3 |

## Dependencies & blocking questions carried into the BRD

1. **Google Places API terms and cost** at required review-text depth across 10 metros — blocks all real-data stories (Epic 2 onward, Phase 1).
2. **Recency-weighting formula** — blocks algorithm refinement (US-2.2 at full fidelity), not launch. Both candidates tested against real spike events.
3. **Occasion taxonomy (8–10 categories)** — blocks Epic 6. Needs user research.
4. **Affiliate program approval** (OpenTable, Booking.com) — non-blocking, runs parallel to Epic 9.
5. **Strategic wedge decision** — travel planning vs. local daily use — decides whether Epic 8/9 (traveler) or Epic 5/8.2 (local retention) leads P1 prioritization.

## Suggested phasing alignment

| Phase (PRD §10) | Epics in scope |
|---|---|
| Phase 0 — Prototypes ✅ | Validated Epics 1–4 UX in POC |
| Phase 1 — Real data, 3 metros | Epics 1, 2, 3, 10 (P0 set) |
| Phase 2 — Actions & retention | Epics 5, 8, 9 |
| Phase 3 — Scale & v2 | Epics 4 (real data), 6, 7; Epic 11 groundwork |
