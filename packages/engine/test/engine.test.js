/**
 * Engine tests. These lock in the behaviours the documentation promises —
 * if a constant is tuned and a promise breaks, a test breaks with it.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../src');

const DAY = 86400000;
const NOW = Date.UTC(2026, 6, 14);
const daysAgo = d => NOW - d * DAY;

/* ───────────────── delight ───────────────── */

test('delight: one Mind-blown scores 7.0, not 10 — smoothing works', () => {
  assert.strictEqual(E.delightScore(['mindblown']), 7.0);
});

test('delight: ten Mind-blowns climb to 9.3 but never hit the ceiling', () => {
  const score = E.delightScore(Array(10).fill('mindblown'));
  assert.strictEqual(score, 9.3);
  assert.ok(score < 10, 'must never reach a perfect 10');
});

test('delight: more Mind-blowns beat fewer', () => {
  const a = E.delightScore(['mindblown', 'mindblown', 'reallygood', 'reallygood']);
  const b = E.delightScore(['mindblown', 'reallygood', 'reallygood']);
  assert.ok(a > b, `${a} should beat ${b}`);
});

test('delight: a genuinely bad dish sinks', () => {
  assert.ok(E.delightScore(['notforme', 'notforme', 'solid']) < 5);
});

test('delight: no ratings returns null, never a fake zero', () => {
  assert.strictEqual(E.delightScore([]), null);
});

test('delight: an unknown tier throws rather than silently scoring wrong', () => {
  assert.throws(() => E.delightScore(['amazing']), /unknown delight tier/);
});

test('delight: fewer than 3 ratings is not rankable', () => {
  assert.strictEqual(E.isRankable(2), false);
  assert.strictEqual(E.isRankable(3), true);
});

test('delight: tierDistribution detects a positive ceiling', () => {
  const d = E.tierDistribution(['mindblown', 'mindblown', 'reallygood', 'solid']);
  assert.strictEqual(d.topHeavyPct, 75);   // the metric that flags lost discrimination
});

/* ───────────────── velocity ───────────────── */

test('velocity: the 39-day prior window is derived, not magic', () => {
  assert.strictEqual(E.PRIOR_WINDOW_DAYS, E.LOOKBACK_DAYS - E.RECENT_WINDOW_DAYS);
  assert.strictEqual(E.PRIOR_WINDOW_DAYS, 39);
});

test('velocity: a surge scores hot', () => {
  const surging = [1, 2, 3, 4, 5, 6].map(daysAgo);
  assert.ok(E.velocity(surging, NOW) >= E.HOT_VELOCITY);
  assert.strictEqual(E.heatBadge(surging, NOW), 'hot');
});

test('velocity: steady lifetime popularity is NOT hot — the whole thesis', () => {
  // evenly spread across the full lookback: beloved, but not accelerating
  const steady = [2, 8, 14, 20, 26, 32, 38, 44, 50, 56].map(daysAgo);
  const v = E.velocity(steady, NOW);
  assert.ok(v < E.HOT_VELOCITY, `steady velocity ${v} must not be hot`);
});

test('velocity: two taps can never be labelled hot', () => {
  assert.strictEqual(E.heatBadge([daysAgo(1), daysAgo(2)], NOW), 'new');
});

test('velocity: events older than the lookback are ignored', () => {
  const { recent, prior } = E.splitWindows([daysAgo(5), daysAgo(30), daysAgo(400)], NOW);
  assert.strictEqual(recent, 1);
  assert.strictEqual(prior, 1);   // the 400-day-old event is out of scope entirely
});

test('velocity: no prior ratings does not divide by zero', () => {
  const v = E.velocity([daysAgo(1)], NOW);
  assert.ok(Number.isFinite(v), 'velocity must stay finite');
});

/* ───────────────── trust ───────────────── */

const meta = (o = {}) => ({ device_id: 'd1', account_age_hours: 500, distance_km: 1, ...o });

test('trust: a coordinated burst of new accounts is excluded', () => {
  // 4 young accounts but only 2 devices — sock puppets on shared hardware
  const burst = [0, 1, 2, 3].map(i => ({
    event_id: `e${i}`, dish_id: 'dish-1', created_at: NOW - i * 60000,
    trust_meta: meta({ device_id: `shared${i % 2}`, account_age_hours: 1 }),
  }));
  const out = E.applyTrustFilter(burst, NOW);
  assert.ok(out.every(e => e.excluded), 'the whole burst should be caught');
  assert.strictEqual(out[0].exclusion_reason, E.REASONS.CLUSTERED_NEW_ACCOUNTS);
});

test('trust: launch-day organic burst on distinct devices is NOT excluded', () => {
  // At launch every account is young. 4 real people, 4 real devices, one
  // genuinely hot dish — this is the signal the product exists to detect.
  const launch = [0, 1, 2, 3].map(i => ({
    event_id: `l${i}`, dish_id: 'dish-hot', created_at: NOW - i * 60000,
    trust_meta: meta({ device_id: `phone${i}`, account_age_hours: 2 }),
  }));
  const out = E.applyTrustFilter(launch, NOW);
  assert.ok(out.every(e => !e.excluded), 'organic launch surge must survive');
});

test('trust: a large young-account burst is excluded even on distinct devices', () => {
  // past CLUSTER_HARD_SIZE, device diversity no longer buys the benefit of
  // the doubt — device farms exist
  const farm = [...Array(E.RULES.CLUSTER_HARD_SIZE)].map((_, i) => ({
    event_id: `farm${i}`, dish_id: 'dish-1', created_at: NOW - i * 60000,
    trust_meta: meta({ device_id: `emu${i}`, account_age_hours: 1 }),
  }));
  const out = E.applyTrustFilter(farm, NOW);
  assert.ok(out.every(e => e.excluded), 'device farms must still be caught');
});

test('trust: normal ratings from established accounts survive', () => {
  const legit = [0, 1, 2].map(i => ({
    event_id: `g${i}`, dish_id: 'dish-2', created_at: NOW - i * DAY,
    trust_meta: meta({ device_id: `dev${i}` }),
  }));
  const out = E.applyTrustFilter(legit, NOW);
  assert.ok(out.every(e => !e.excluded), 'real signal must not be filtered');
});

test('trust: rating a place 900km away is excluded', () => {
  const far = [{ event_id: 'f1', dish_id: 'd', created_at: NOW, trust_meta: meta({ distance_km: 900 }) }];
  assert.strictEqual(E.applyTrustFilter(far, NOW)[0].exclusion_reason, E.REASONS.GEO_IMPLAUSIBLE);
});

test('trust: exclusion flags, never deletes — every row survives for audit', () => {
  const evts = [
    { event_id: 'a', dish_id: 'd', created_at: NOW, trust_meta: meta({ distance_km: 900 }) },
    { event_id: 'b', dish_id: 'd', created_at: NOW, trust_meta: meta() },
  ];
  const out = E.applyTrustFilter(evts, NOW);
  assert.strictEqual(out.length, 2, 'input length must be preserved');
  assert.ok(out.every(e => 'excluded' in e && 'exclusion_reason' in e));
});

test('trust: the filter never mutates the input ledger', () => {
  const evts = [{ event_id: 'x', dish_id: 'd', created_at: NOW, trust_meta: meta() }];
  E.applyTrustFilter(evts, NOW);
  assert.ok(!('excluded' in evts[0]), 'append-only contract: input untouched');
});

test('trust: audit summary reports every exclusion with a reason', () => {
  const evts = [
    { event_id: 'a', dish_id: 'd', created_at: NOW, trust_meta: meta({ distance_km: 900 }) },
    { event_id: 'b', dish_id: 'd', created_at: NOW, trust_meta: meta() },
  ];
  const s = E.auditSummary(E.applyTrustFilter(evts, NOW));
  assert.strictEqual(s.total, 2);
  assert.strictEqual(s.excluded, 1);
  assert.strictEqual(s.byReason[E.REASONS.GEO_IMPLAUSIBLE], 1);
});

/* ───────────────── ranking / volume bias ───────────────── */

test('rank: a small-city surge beats a big-city coast — the volume-bias fix', () => {
  // Gilbert: 40 ratings, genuinely surging in the recent window
  const gilbert = {
    dish_id: 'birria-gilbert',
    tiers: Array(40).fill('mindblown'),
    timestamps: [...Array(36)].map((_, i) => daysAgo(i % 21))      // packed into recent
      .concat([daysAgo(50), daysAgo(52), daysAgo(54), daysAgo(56)]),
  };
  // NYC: 400 ratings, beloved for years, flat — coasting on volume
  const nyc = {
    dish_id: 'slice-nyc',
    tiers: Array(400).fill('mindblown'),
    timestamps: [...Array(400)].map((_, i) => daysAgo(i % 60)),    // spread evenly
  };
  const ranked = E.rankWeighted([nyc, gilbert], NOW);
  assert.strictEqual(ranked[0].dish_id, 'birria-gilbert',
    'the surging small-city dish must win — velocity, not volume');
});

test('rank: but a 3-rating fluke does NOT beat a well-evidenced surge', () => {
  const fluke = { dish_id: 'fluke', tiers: Array(3).fill('mindblown'), timestamps: [daysAgo(0), daysAgo(0), daysAgo(1)] };
  const real  = { dish_id: 'real',  tiers: Array(60).fill('mindblown'),
                  timestamps: [...Array(54)].map((_, i) => daysAgo(i % 21)).concat([daysAgo(45), daysAgo(48), daysAgo(50), daysAgo(52), daysAgo(54), daysAgo(56)]) };
  const ranked = E.rankWeighted([fluke, real], NOW);
  assert.strictEqual(ranked[0].dish_id, 'real', 'confidence weighting must suppress tiny-sample noise');
});

test('rank: a badly-rated dish never trends, however fast ratings arrive', () => {
  const bad  = { dish_id: 'bad',  tiers: Array(30).fill('notforme'),  timestamps: [...Array(30)].map((_, i) => daysAgo(i % 5)) };
  const good = { dish_id: 'good', tiers: Array(30).fill('reallygood'), timestamps: [...Array(30)].map((_, i) => daysAgo(i % 21)) };
  const ranked = E.rankWeighted([bad, good], NOW);
  assert.strictEqual(ranked[0].dish_id, 'good', 'delight gates heat');
});

test('rank: confidence saturates — the first ratings matter, the 400th does not', () => {
  const firstFifty = E.confidence(50) - E.confidence(3);    // 3 -> 50 ratings
  const next350    = E.confidence(400) - E.confidence(50);  // 50 -> 400 ratings
  assert.ok(firstFifty > next350 * 3,
    `evidence should saturate: first 50 buys ${firstFifty.toFixed(2)}, next 350 buys ${next350.toFixed(2)}`);
  assert.ok(E.confidence(400) < 1, 'confidence must never reach certainty');
});

test('rank: unrankable dishes are excluded from weighted ranking', () => {
  const thin = { dish_id: 'thin', tiers: ['mindblown'], timestamps: [daysAgo(0)] };
  assert.strictEqual(E.rankWeighted([thin], NOW).length, 0);
});

test('summarize: produces the shape the API serves', () => {
  const s = E.summarize({ dish_id: 'd1', tiers: ['mindblown', 'reallygood', 'reallygood'], timestamps: [daysAgo(1), daysAgo(3), daysAgo(5)] }, NOW);
  assert.deepStrictEqual(Object.keys(s).sort(),
    ['badge', 'computed_at', 'count', 'dish_id', 'rankable', 'score', 'velocity'].sort());
  assert.strictEqual(s.count, 3);
  // 7.4, not the 8.2 the old prototype's pos/neg formula produced for the same
  // ratings — the exact drift this package exists to eliminate.
  assert.strictEqual(s.score, 7.4);
});

/* ───────────────── rollups (place & geo) ───────────────── */

// a dish with n timestamps spread through the recent window
const mkDish = (tiers, n, offset = 0) => ({
  tiers,
  timestamps: [...Array(n)].map((_, i) => daysAgo((i % 20) + offset)),
});

test('rollup: a place is as good as its best dishes, not its menu average', () => {
  const standout = Array(10).fill('mindblown');
  const filler = Array(5).fill('solid');
  const withTail = E.placeSummary([
    mkDish(standout, 10), mkDish(filler, 5), mkDish(filler, 5),
    mkDish(filler, 5), mkDish(filler, 5), mkDish(filler, 5),
  ], NOW);
  const noTail = E.placeSummary([mkDish(standout, 10), mkDish(filler, 5), mkDish(filler, 5)], NOW);
  assert.strictEqual(withTail.score, noTail.score,
    'a longer mediocre tail must not drag the place score down');
});

test('rollup: a place with no rankable dish has null score, never a fake zero', () => {
  const s = E.placeSummary([{ tiers: ['mindblown'], timestamps: [daysAgo(1)] }], NOW);
  assert.strictEqual(s.score, null);
});

test('rollup: geo heat is ~50 when steady, hotter when surging, cooler when cooling', () => {
  // steady: same arrival rate in both windows, well evidenced
  const steady = [...Array(60)].map((_, i) => daysAgo(i));
  // surging: everything recent, well evidenced
  const surge = [...Array(60)].map((_, i) => daysAgo(i % 18));
  // cooling: everything in the prior window
  const cooling = [...Array(60)].map((_, i) => daysAgo(25 + (i % 30)));
  const hSteady = E.geoHeat(steady, NOW);
  const hSurge = E.geoHeat(surge, NOW);
  const hCool = E.geoHeat(cooling, NOW);
  assert.ok(Math.abs(hSteady - 50) <= 8, `steady should sit near 50, got ${hSteady}`);
  assert.ok(hSurge > hSteady, `surge (${hSurge}) must beat steady (${hSteady})`);
  assert.ok(hCool < hSteady, `cooling (${hCool}) must sit below steady (${hSteady})`);
  for (const h of [hSteady, hSurge, hCool]) assert.ok(h >= 0 && h <= 100);
});

test('rollup: a tiny-sample spike cannot max out the map', () => {
  // 4 ratings all arriving today = astronomical raw velocity, no evidence
  const fluke = [daysAgo(0), daysAgo(0), daysAgo(1), daysAgo(1)];
  const wellEvidenced = [...Array(80)].map((_, i) => daysAgo(i % 18));
  assert.ok(E.geoHeat(fluke, NOW) < E.geoHeat(wellEvidenced, NOW),
    'confidence damping must beat raw ratio on the map, same as in ranking');
});

test('rollup: rankPlaces — a surging small place outranks a big steady one', () => {
  const ranked = E.rankPlaces([
    { place_id: 'big-steady', velocity: 1.0, rating_count: 400 },
    { place_id: 'small-surge', velocity: 3.0, rating_count: 40 },
  ]);
  assert.strictEqual(ranked[0].place_id, 'small-surge');
  assert.deepStrictEqual(ranked.map(p => p.rank_in_city), [1, 2]);
  assert.strictEqual(ranked[0].velocity_pct, 100);
  assert.strictEqual(ranked[1].velocity_pct, 0);
});
