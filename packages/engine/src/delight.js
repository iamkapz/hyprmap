/**
 * delight.js — how good is it?
 *
 * Captures the DELIGHT axis (ADR-0004). Kept strictly separate from velocity:
 * this module never asks how fast ratings arrive, only how good the thing is.
 *
 * All tuning constants live here and nowhere else. The feasibility study
 * validates them; when it does, this is the one file that changes.
 */

/** The 4-tier ladder. Top-weighted: more resolution at the good end, because
 *  people come to Hyprmap to find standouts, not to catalogue mediocrity. */
const TIERS = Object.freeze({
  mindblown:  { points: 10, emoji: '🤯', label: 'Mind-blown' },
  reallygood: { points: 8,  emoji: '😄', label: 'Really good' },
  solid:      { points: 6,  emoji: '🙂', label: 'Solid' },
  notforme:   { points: 2,  emoji: '😕', label: 'Not for me' },
});

/**
 * PROVISIONAL (ADR-0004). These are prototype placeholders awaiting the
 * feasibility study. Revisit if the live tier distribution shows a positive
 * ceiling (most ratings landing in the top two tiers = no discrimination).
 */
const PRIOR = 5.5;   // neutral anchor a dish regresses toward
const K     = 2;     // smoothing strength, in "virtual ratings"

/** Minimum ratings before a dish is eligible to rank at all. Without this,
 *  a single enthusiastic tap can top a city. */
const MIN_RATINGS_TO_RANK = 3;

/**
 * Bayesian-smoothed average of tier points, on a 1–10 scale.
 *
 * Smoothing is what stops one 🤯 minting a perfect 10: a new dish starts
 * near neutral and has to *earn* its way to the extremes with volume.
 *
 *   score = (Σpoints + PRIOR·K) / (n + K)
 *
 * @param {string[]} tiers - tier keys, e.g. ['mindblown','solid']
 * @returns {number|null} score rounded to 1dp, or null if there are no ratings
 */
function delightScore(tiers) {
  if (!tiers || tiers.length === 0) return null;
  let sum = 0;
  for (const t of tiers) {
    const tier = TIERS[t];
    if (!tier) throw new Error(`unknown delight tier: ${t}`);
    sum += tier.points;
  }
  return Math.round(((sum + PRIOR * K) / (tiers.length + K)) * 10) / 10;
}

/** Is this dish rated enough to appear in a ranking? */
function isRankable(count) {
  return count >= MIN_RATINGS_TO_RANK;
}

/** Distribution of tiers — the metric that detects a positive ceiling. */
function tierDistribution(tiers) {
  const out = { mindblown: 0, reallygood: 0, solid: 0, notforme: 0 };
  for (const t of tiers) if (out[t] !== undefined) out[t]++;
  const n = tiers.length || 1;
  const pct = {};
  for (const k of Object.keys(out)) pct[k] = Math.round((out[k] / n) * 1000) / 10;
  return { counts: out, pct, topHeavyPct: pct.mindblown + pct.reallygood };
}

module.exports = {
  TIERS, PRIOR, K, MIN_RATINGS_TO_RANK,
  delightScore, isRankable, tierDistribution,
};
