/**
 * rollup.js — dish scores become place scores become map heat.
 *
 * The batch job's steps 5-6 write place_score and geo_score from these and
 * ONLY these. If a rollup number is computed anywhere else, that's the
 * formula drift this package exists to prevent (CONTRIBUTING rule 1).
 *
 * No new formulas are invented here. Velocity at any scope is THE velocity
 * function applied to the union of that scope's rating timestamps; confidence
 * is THE confidence function from rank.js. Rollups only decide how existing
 * formulas aggregate.
 *
 * PROVISIONAL (study tunes): TOP_DISHES, and the v/(v+1) heat curve.
 */

const { velocity, heatBadge } = require('./velocity');
const { delightScore, isRankable } = require('./delight');
const { confidence } = require('./rank');

/** A place is as good as its best dishes. Averaging the whole menu would
 *  punish a large menu for existing; one standout is what gets you in the
 *  door. Top-3 keeps a single fluke from carrying a place alone. */
const TOP_DISHES = 3;

/**
 * Roll one place's dishes up to the row place_score stores.
 * @param {Array<{tiers:string[], timestamps:number[]}>} dishes
 * @returns {{score:number|null, velocity:number, badge:string, rating_count:number}}
 */
function placeSummary(dishes, now = Date.now()) {
  const dishScores = dishes
    .filter(d => isRankable(d.timestamps.length))
    .map(d => delightScore(d.tiers))
    .filter(s => s !== null)
    .sort((a, b) => b - a)
    .slice(0, TOP_DISHES);

  const allTimestamps = dishes.flatMap(d => d.timestamps);
  const score = dishScores.length
    ? Math.round((dishScores.reduce((a, b) => a + b, 0) / dishScores.length) * 10) / 10
    : null;   // no rankable dish = no score, never a fake zero

  return {
    score,
    velocity: Math.round(velocity(allTimestamps, now) * 100) / 100,
    badge: heatBadge(allTimestamps, now),
    rating_count: allTimestamps.length,
  };
}

/**
 * Heat for the map, 0–100. Absolute, not cohort-relative, so a state's colour
 * means the same thing this week as last week and a lone covered city isn't
 * automatically the "hottest" by default.
 *
 * Confidence-damped velocity through a saturating curve:
 *
 *   vc   = v ^ confidence(n)        n small → vc pulled toward 1 (neutral)
 *   heat = 100 · vc / (vc + 1)      v=1 → 50 (steady), 2x → ~67, cooling → <50
 *
 * A 20x "spike" off four ratings lands near the middle; a well-evidenced 3x
 * surge burns visibly. Same anti-volume-bias stance as rankWeighted.
 */
function geoHeat(timestamps, now = Date.now()) {
  const v = Math.max(velocity(timestamps, now), 0.01);
  const vc = Math.pow(v, confidence(timestamps.length));
  return Math.round((100 * vc) / (vc + 1));
}

/**
 * Order a cohort of places (one city, one mode) and assign the two fields
 * place_score stores about standing: dense rank and velocity percentile.
 * Ordering uses the same confidence-damped heat as the map, so a card's rank
 * and its city's glow can never disagree.
 * @param {Array<{place_id:string, velocity:number, rating_count:number}>} places
 */
function rankPlaces(places) {
  const damped = p => Math.pow(Math.max(p.velocity, 0.01), confidence(p.rating_count));
  const sorted = [...places].sort((a, b) => damped(b) - damped(a));
  const n = sorted.length;
  return sorted.map((p, i) => ({
    ...p,
    rank_in_city: i + 1,
    velocity_pct: n === 1 ? 100 : Math.round(((n - 1 - i) / (n - 1)) * 100),
  }));
}

module.exports = { TOP_DISHES, placeSummary, geoHeat, rankPlaces };
