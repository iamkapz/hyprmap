# Hyprmap — Dish Radar Feasibility Study Protocol
**Codename:** Spark · **Track:** Technical validation (study) · **Data:** Yelp Open Dataset (internal / academic use) · **Draft v1**

---

## Purpose — the one question this study answers

**Is the velocity-weighted dish-sentiment algorithm good enough to build a product on?**

That's it. The study is a go / tune / no-go gate on the *engine* — the pipeline in the Dish Radar build (dish extraction → sentiment → 1–10 score → velocity → ranking). It runs entirely internally on the Yelp Open Dataset, which the academic license permits for research use as long as nothing is publicly displayed.

**What this study does *not* do:** it does not resolve whether you can legally source and display this data at scale. That's the parallel licensing track. Keeping the two separate is the whole point — the study de-risks the *tech*, the licensing conversations de-risk the *rights*, and you commit real build money only when both come back green.

One useful side effect: the study quantifies *how much review depth a trustworthy dish score needs* (Phase 5). That number becomes a concrete ask in the licensing negotiation — "we need X reviews per place," instead of a vague request.

---

## What "believable" is measured against — three ground-truth anchors

A ranking is only trustworthy if you can check it against something real. The Yelp Open Dataset gives you three independent anchors, which is why it's the right study bed:

1. **Per-review star ratings (built in).** Every review carries the 1–5 stars the reviewer actually gave. This is objective ground truth for the *sentiment* step: your text-derived sentiment should track the star rating. If it doesn't, step 2 is broken and nothing downstream matters.
2. **A blind human panel.** For the *ranking* step, star ratings aren't enough — no dataset has a "correct" list of each city's standout dishes. So a small panel judges plausibility: does the top-ranked dish at each place look like a genuine standout? This catches the failures numbers can't.
3. **External cross-reference.** Where a place has a visible Yelp "Popular Dishes" list or a heavily-photographed dish, that's a third check the pipeline never saw. Agreement is a strong signal; disagreement is a lead to investigate, not an automatic fail.

Sentiment gets validated by anchor 1 (objective), ranking by anchors 2 and 3 (judgment + external). No single anchor carries the whole study.

---

## Setup

Confirm which metros the current Yelp Open Dataset release covers, then pick the one with the densest restaurant coverage — you want enough reviews-per-place that dish-level signal is real, not noise. Filter the business file to restaurants via the `categories` field. The pipeline reads the review file (text + timestamp + star rating) and, optionally, the tips file (short posts that often name dishes).

Everything runs on a local machine or private notebook. Internal only — no output leaves the study environment. This keeps you squarely inside the dataset's research-use terms.

---

## The five phases — each with a pass bar you either clear or don't

| # | Phase | Question it answers | Method | Pass bar |
|---|---|---|---|---|
| 1 | **Sentiment fidelity** | Does the text-sentiment score reflect how the reviewer actually felt? | Run the scorer on a large review sample; compare computed sentiment to the star rating each review carries. | 4–5★ reviews score net-positive and 1–2★ score net-negative in **≥ 80%** of cases. (Or Spearman correlation ≥ 0.5 between sentiment and stars.) |
| 2 | **Dish extraction quality** | Does it find the right dishes and not hallucinate them? | Hand-label dish mentions in a random 300–500 review sample; compare to what the extractor caught. | Precision **≥ 0.85** (mentions it catches are real) and recall **≥ 0.60** (catches most real mentions). Precision is weighted higher — a wrong dish erodes trust faster than a missed one. |
| 3 | **Ranking believability** | Do the top dishes look genuinely right to a human? | Generate top-10 dishes per place/city; a blind panel of 3–5 people rates each as plausible-standout / unsure / obviously-wrong. Cross-check against anchor 3 where available. | **≥ 70%** rated plausible-standout and **< 15%** obviously-wrong. |
| 4 | **Velocity & manipulation resistance** | Does the trend signal catch real surges without being fooled by fakes? | The dataset is historical, so use **injection**: (a) synthetically cluster recent positive reviews for a chosen dish, confirm velocity flags it; (b) inject a fake-looking burst (new accounts, near-identical text, tight timestamps), confirm it gets caught by the bot filter *before* it can move the ranking. | Genuine injected spike is flagged; fake burst is suppressed once the filter is on. This validates the PRD's rule that **filtering ships before recency weighting**. |
| 5 | **Parameter tuning sweep** | What settings make it most trustworthy? | Sweep the dials (below) and measure their effect on Phases 1–4 metrics. | Produces a recommended default config + the recency-weighting decision. |

---

## The dials to tune (Phase 5 output)

These are the knobs the sweep resolves. Each maps to a real product decision, and two of them close open questions the PRD flagged:

1. **Sentiment gate** — should a dish need net-positive sentiment before it can earn a "Rising" badge? *(The refinement the Dish Radar build already surfaced: velocity and sentiment are independent, so a badly-reviewed dish can still be "recent." Decide whether to gate it.)*
2. **Recency window** — 14 vs 21 vs 30 days for the "recent" split. Shorter catches flash trends faster but is noisier. **This resolves the PRD's open recency-weighting question for algorithm refinement.**
3. **Volume floor** — minimum mentions before a dish is eligible to rank, so a single glowing review can't top the chart.
4. **Smoothing strength** — the `+1/+2` in the score formula. Tune so low-volume dishes neither dominate nor vanish.
5. **Dictionary coverage** — how much manual dish-dictionary curation per cuisine vs. automatic phrase extraction. Measures the ongoing human cost of new cities.
6. **Negation / sarcasm handling** — is the simple negation rule enough, or does the sentiment step need a proper trained classifier? *(Note: still no LLM, per the PRD non-goal — a classical trained sentiment model is the fallback, not a generative one.)*

---

## Deliverables

At the end you should hold:

- **A go / tune / no-go call** on the algorithm, backed by the Phase 1–4 numbers.
- **A recommended default configuration** (window, floor, smoothing, gate).
- **The recency-weighting formula decision** — closes a PRD blocking question for algorithm refinement.
- **A minimum-review-depth figure** — how many reviews per place are needed for a stable dish score. Feeds straight into the licensing ask.
- **A prioritized weakness list** — the pipeline's failure modes, ranked, so the pre-launch fix list writes itself.

---

## Threats to validity — read before trusting the results

- **Historical snapshot, not live.** The dataset is a point-in-time export, so real trend spikes can't be observed directly — hence the injection method in Phase 4. Velocity is validated for *mechanics and manipulation resistance*, not for real-world detection latency. That latter number only comes from live data in Phase 1 of the real build.
- **Metro coverage.** The dataset's cities may not include your Phase-1 launch metros (Austin / Phoenix / Atlanta). The algorithm generalizes; the *dish dictionaries* are city/cuisine-specific and will need rebuilding for launch metros. Budget for that.
- **License boundary.** Research/internal use only. Findings, aggregate metrics, and the tuned config are yours to keep and act on; the underlying review text and any place-level display are not for external use. Commercializing still requires the license the parallel track is chasing.

---

## Timeline

Fits inside the two-week build / two-week analyze box from the validation experiment. Phases 1–2 are a few days of scripting and labeling; Phase 3 is the panel's turnaround; Phases 4–5 are the sweep. The output lands in time to inform both the go/no-go and the licensing conversations while they're still open.
