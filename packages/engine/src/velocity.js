/**
 * velocity.js — how fast is love arriving?
 *
 * The HEAT axis. This is the entire product thesis: rate of change, never
 * absolute count. A place with 40,000 lifetime reviews and flat velocity must
 * not outrank a place with 300 reviews that are suddenly pouring in.
 *
 * Deliberately independent of delight.js. A dish can be merely "really good"
 * and still be the hottest thing in the country, and vice versa.
 */

/**
 * Windows. RESOLVES the "39-day magic number" flagged as an open item in the
 * architecture doc: 39 was never arbitrary, it's simply what's left of the
 * lookback horizon after the recent window. Encoding the derivation means the
 * relationship can't silently drift when someone tunes RECENT_WINDOW_DAYS.
 */
const LOOKBACK_DAYS       = 60;                              // total history considered
const RECENT_WINDOW_DAYS  = 21;                              // PROVISIONAL — study tunes this
const PRIOR_WINDOW_DAYS   = LOOKBACK_DAYS - RECENT_WINDOW_DAYS;  // = 39

/** Smoothing so a dish with zero prior-window ratings doesn't divide by zero
 *  and rocket to infinite velocity on its first tap. */
const PRIOR_SMOOTHING = 0.5;

/** Thresholds for the badges the UI shows. PROVISIONAL. */
const HOT_VELOCITY    = 2.0;   // recent rate is 2x+ the prior rate
const RISING_VELOCITY = 1.2;
const MIN_RATINGS_FOR_HOT = 3; // never call something "hot" off one or two taps

/**
 * Split timestamps into the recent and prior windows.
 * @param {number[]} timestamps - epoch ms
 * @param {number} now - epoch ms
 */
function splitWindows(timestamps, now = Date.now()) {
  const DAY = 86400000;
  let recent = 0, prior = 0;
  for (const t of timestamps) {
    const age = (now - t) / DAY;
    if (age < 0) continue;                       // ignore future-dated events
    if (age <= RECENT_WINDOW_DAYS) recent++;
    else if (age <= LOOKBACK_DAYS) prior++;      // older than lookback = irrelevant
  }
  return { recent, prior };
}

/**
 * Velocity = recent arrival rate ÷ prior arrival rate.
 *
 *   > 1  means accelerating
 *   = 1  means steady
 *   < 1  means cooling
 *
 * Rates (not raw counts) so windows of different lengths compare fairly.
 * @returns {number}
 */
function velocity(timestamps, now = Date.now()) {
  const { recent, prior } = splitWindows(timestamps, now);
  const recentRate = recent / RECENT_WINDOW_DAYS;
  const priorRate  = (prior + PRIOR_SMOOTHING) / PRIOR_WINDOW_DAYS;
  return recentRate / priorRate;
}

/**
 * The badge shown on a card. Requires a floor of ratings so a brand-new dish
 * with two taps can't be labelled "hot".
 * @returns {'hot'|'rising'|'steady'|'new'}
 */
function heatBadge(timestamps, now = Date.now()) {
  if (timestamps.length < MIN_RATINGS_FOR_HOT) return 'new';
  const v = velocity(timestamps, now);
  if (v >= HOT_VELOCITY) return 'hot';
  if (v >= RISING_VELOCITY) return 'rising';
  return 'steady';
}

module.exports = {
  LOOKBACK_DAYS, RECENT_WINDOW_DAYS, PRIOR_WINDOW_DAYS,
  HOT_VELOCITY, RISING_VELOCITY, MIN_RATINGS_FOR_HOT,
  splitWindows, velocity, heatBadge,
};
