/**
 * trust.js — is this signal real?
 *
 * Runs BEFORE scoring (architecture doc §6, ADR-0002). A velocity-ranked,
 * first-party system is more gameable than a lifetime-volume one, and the Heat
 * Scout economy actively pays a bonus for being *early + positive* on a dish —
 * which is precisely what an owner brigading their own dish looks like. So the
 * thresholds here are tuned against that incentive, not in isolation.
 *
 * Phase 1 is heuristics only. No ML (see architecture doc §7).
 *
 * NON-NEGOTIABLE: this never deletes. It flags `excluded` + `reason`, so every
 * decision is auditable and re-scorable when the rules change.
 */

const RULES = Object.freeze({
  RATE_CAP_PER_DEVICE_PER_DAY: 20,   // a real person doesn't rate 20 dishes a day
  MIN_ACCOUNT_AGE_HOURS: 24,         // brand-new account + trending dish = suspect
  CLUSTER_MIN_SIZE: 3,               // N young accounts SHARING devices on one dish...
  CLUSTER_HARD_SIZE: 8,              // ...or this many even on distinct devices
  CLUSTER_WINDOW_MINUTES: 60,        // ...inside this window = coordinated
  GEO_MAX_KM: 50,                    // rating a place you're nowhere near
});

const REASONS = Object.freeze({
  RATE_CAP: 'rate_cap_exceeded',
  CLUSTERED_NEW_ACCOUNTS: 'clustered_new_accounts',
  GEO_IMPLAUSIBLE: 'geo_implausible',
});

/**
 * @typedef {Object} RatingEvent
 * @property {string} event_id
 * @property {string} dish_id
 * @property {number} created_at    epoch ms
 * @property {Object} trust_meta    { device_id, account_age_hours, distance_km }
 */

/** Great-circle-free approximation is fine here; callers supply distance_km. */
function geoImplausible(e) {
  const d = e.trust_meta?.distance_km;
  return typeof d === 'number' && d > RULES.GEO_MAX_KM;
}

/**
 * Detect coordinated bursts: several young accounts rating the same dish
 * inside a tight window. This is the rule that specifically counters the
 * "early bonus" incentive the gamification layer creates.
 *
 * Device diversity is the discriminator. At launch EVERY account is young, so
 * "N young accounts in an hour" alone would exclude exactly the organic surges
 * the product exists to detect. Coordinated activity betrays itself through
 * device reuse (sock-puppet accounts on shared hardware); a burst on all
 * distinct devices is only flagged past CLUSTER_HARD_SIZE, sized so ordinary
 * launch-day traffic on a popular dish does not trip it.
 */
function findClusters(events) {
  const flagged = new Set();
  const byDish = new Map();
  for (const e of events) {
    if (!byDish.has(e.dish_id)) byDish.set(e.dish_id, []);
    byDish.get(e.dish_id).push(e);
  }
  const windowMs = RULES.CLUSTER_WINDOW_MINUTES * 60000;

  for (const list of byDish.values()) {
    const young = list
      .filter(e => (e.trust_meta?.account_age_hours ?? Infinity) < RULES.MIN_ACCOUNT_AGE_HOURS)
      .sort((a, b) => a.created_at - b.created_at);

    // sliding window over young accounts on this dish
    for (let i = 0; i < young.length; i++) {
      const bucket = young.filter(e =>
        e.created_at >= young[i].created_at &&
        e.created_at <= young[i].created_at + windowMs);
      // a missing device_id collapses into the Set and reads as reuse — an
      // event that can't identify its device doesn't get the benefit of doubt
      const devices = new Set(bucket.map(e => e.trust_meta?.device_id));
      const deviceReuse = devices.size < bucket.length;
      if ((bucket.length >= RULES.CLUSTER_MIN_SIZE && deviceReuse)
          || bucket.length >= RULES.CLUSTER_HARD_SIZE) {
        for (const e of bucket) flagged.add(e.event_id);
      }
    }
  }
  return flagged;
}

/**
 * Apply every rule. Returns a NEW array — the input is never mutated, matching
 * the append-only ledger contract.
 * @param {RatingEvent[]} events
 * @returns {Array<RatingEvent & {excluded:boolean, exclusion_reason:string|null}>}
 */
function applyTrustFilter(events, now = Date.now()) {
  const clustered = findClusters(events);
  const perDeviceDay = new Map();

  return events.map(e => {
    let excluded = false, reason = null;

    // rule 1 — per-device daily rate cap
    const day = Math.floor(e.created_at / 86400000);
    const key = `${e.trust_meta?.device_id}|${day}`;
    const seen = (perDeviceDay.get(key) || 0) + 1;
    perDeviceDay.set(key, seen);
    if (seen > RULES.RATE_CAP_PER_DEVICE_PER_DAY) { excluded = true; reason = REASONS.RATE_CAP; }

    // rule 2 — coordinated burst of young accounts
    if (!excluded && clustered.has(e.event_id)) {
      excluded = true; reason = REASONS.CLUSTERED_NEW_ACCOUNTS;
    }
    // rule 3 — rating a place you're nowhere near
    if (!excluded && geoImplausible(e)) {
      excluded = true; reason = REASONS.GEO_IMPLAUSIBLE;
    }
    // NOTE: a young account is never excluded for its age ALONE — age only
    // matters inside a coordinated cluster (rule 2). A standalone age rule
    // would exclude the entire launch cohort, when every account is new.

    return { ...e, excluded, exclusion_reason: reason };
  });
}

/** Audit summary — what the batch job logs every run. */
function auditSummary(filtered) {
  const total = filtered.length;
  const excluded = filtered.filter(e => e.excluded);
  const byReason = {};
  for (const e of excluded) byReason[e.exclusion_reason] = (byReason[e.exclusion_reason] || 0) + 1;
  return {
    total,
    kept: total - excluded.length,
    excluded: excluded.length,
    exclusionRate: total ? Math.round((excluded.length / total) * 1000) / 10 : 0,
    byReason,
  };
}

module.exports = { RULES, REASONS, applyTrustFilter, auditSummary, findClusters };
