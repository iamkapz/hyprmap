/**
 * rank.js — ordering results at any geography.
 *
 * Addresses the volume-bias problem surfaced while building the discovery UI:
 * a flat velocity sort lets high-volume metros dominate simply because they're
 * big. For a product whose thesis is "velocity, not volume", that's backwards —
 * a Gilbert dish with 300 ratings that's genuinely surging should be able to
 * beat an NYC dish coasting on 42,000 lifetime reviews.
 *
 * OPEN QUESTION (study owns this): which strategy is correct. Both are
 * implemented so the study can A/B them against real data instead of arguing.
 */

const { velocity, heatBadge } = require('./velocity');
const { delightScore, isRankable } = require('./delight');

/**
 * Strategy A — RAW. Sort by velocity alone.
 * Honest to the thesis, but noisy: tiny samples produce wild velocity ratios.
 */
function rankRaw(dishes, now = Date.now()) {
  return [...dishes].sort((a, b) => velocity(b.timestamps, now) - velocity(a.timestamps, now));
}

/**
 * Strategy B — CONFIDENCE-WEIGHTED (recommended default).
 * Damp velocity by how much evidence supports it, so a 10x spike off 3 ratings
 * doesn't beat a 3x spike off 300. Small places still compete — they just have
 * to be *really* surging — while noise is suppressed.
 *
 *   confidence = n / (n + C)      → 0..1, rises with sample size
 *   effective  = velocity^confidence × delight_weight
 *
 * Note this deliberately does NOT reward raw volume: confidence saturates.
 * Past ~50 ratings, extra volume buys almost nothing. That's the difference
 * between "enough evidence" and "biggest city wins".
 */
const CONFIDENCE_C = 12;   // PROVISIONAL — study tunes

function confidence(n) {
  return n / (n + CONFIDENCE_C);
}

function effectiveHeat(dish, now = Date.now()) {
  const n = dish.timestamps.length;
  const v = velocity(dish.timestamps, now);
  const c = confidence(n);
  // delight acts as a gate, not a booster: a badly-rated dish shouldn't trend
  const score = delightScore(dish.tiers) ?? 5.5;
  const delightWeight = Math.max(0, (score - 4) / 6);   // 4.0 -> 0, 10 -> 1
  return Math.pow(Math.max(v, 0.01), c) * delightWeight;
}

function rankWeighted(dishes, now = Date.now()) {
  return [...dishes]
    .filter(d => isRankable(d.timestamps.length))
    .sort((a, b) => effectiveHeat(b, now) - effectiveHeat(a, now));
}

/** Build the object the API serves for one dish. */
function summarize(dish, now = Date.now()) {
  return {
    dish_id: dish.dish_id,
    score: delightScore(dish.tiers),
    count: dish.tiers.length,
    velocity: Math.round(velocity(dish.timestamps, now) * 100) / 100,
    badge: heatBadge(dish.timestamps, now),
    rankable: isRankable(dish.timestamps.length),
    computed_at: now,
  };
}

module.exports = { rankRaw, rankWeighted, effectiveHeat, confidence, summarize, CONFIDENCE_C };
