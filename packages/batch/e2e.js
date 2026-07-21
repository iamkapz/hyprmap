#!/usr/bin/env node
/**
 * End-to-end batch test (BATCH-6 verification). Against a REAL Postgres —
 * point DATABASE_URL at a throwaway Neon branch or local db, never at data
 * you care about (it loads db/fixtures.sql).
 *
 *   node packages/batch/e2e.js
 *
 * Applies the schema if absent, loads fixtures, runs the batch twice, and
 * asserts the promises: brigade excluded, surge hot, steady not hot,
 * fluke unrankable, coverage gaps absent from the map, and a second run
 * that reads nothing and changes nothing (idempotency + watermark).
 */
const { Client } = require('pg');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const ROOT = path.resolve(__dirname, '../..');

function loadEnv() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
      const m = line.match(/^DATABASE_URL=(.+)$/);
      if (m) process.env.DATABASE_URL = m[1].trim().replace(/^["']|["']$/g, '');
    }
  } catch { /* no .env — the check below reports it */ }
}

function runBatch() {
  execFileSync('node', [path.join(__dirname, 'run.js')], {
    stdio: 'inherit', env: process.env,
  });
}

async function main() {
  loadEnv();
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL not set (env or .env). Point it at a THROWAWAY database.');
  }
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();

  const hasSchema = (await db.query(
    `SELECT to_regclass('rating_event') IS NOT NULL AS ok`)).rows[0].ok;
  if (!hasSchema) {
    console.log('[e2e] applying db/schema.sql');
    await db.query(readFileSync(path.join(ROOT, 'db/schema.sql'), 'utf8'));
  }

  console.log('[e2e] loading fixtures');
  await db.query(readFileSync(path.join(ROOT, 'db/fixtures.sql'), 'utf8'));

  console.log('[e2e] ── batch run 1 ──');
  runBatch();

  // ── trust promises ─────────────────────────────────────────────────────
  const excl = await db.query(
    `SELECT exclusion_reason, count(*)::int AS n FROM rating_event
      WHERE dish_id = 'fx-gold-latte' AND excluded GROUP BY 1 ORDER BY 1`);
  const byReason = Object.fromEntries(excl.rows.map(r => [r.exclusion_reason, r.n]));
  assert.strictEqual(byReason.clustered_new_accounts, 5, 'brigade of 5 must be excluded');
  assert.strictEqual(byReason.geo_implausible, 1, '900km rating must be excluded');
  const birriaExcluded = (await db.query(
    `SELECT count(*)::int AS n FROM rating_event WHERE dish_id = 'fx-birria-tacos' AND excluded`)).rows[0].n;
  assert.strictEqual(birriaExcluded, 0, 'organic surge must survive the filter');

  // ── scoring promises ───────────────────────────────────────────────────
  const scores = Object.fromEntries((await db.query(
    `SELECT dish_id, score, badge, is_hot, rankable FROM dish_score`)).rows
    .map(r => [r.dish_id, r]));
  assert.ok(scores['fx-birria-tacos'].is_hot, 'the surge must badge hot');
  assert.ok(!scores['fx-pancakes'].is_hot, 'steady lifetime popularity is NOT hot — the thesis');
  assert.ok(!scores['fx-consome'].rankable, '2 ratings is below the ranking floor');
  assert.ok(!scores['fx-gold-latte'], 'a fully-excluded dish gets no score row');

  // ── rollup promises ────────────────────────────────────────────────────
  const places = (await db.query(
    `SELECT place_id, rank_in_city FROM place_score ORDER BY rank_in_city`)).rows;
  assert.strictEqual(places[0].place_id, 'fx-casa-birria', 'the surging place ranks #1 in Gilbert');
  assert.ok(!places.find(p => p.place_id === 'fx-hype-house'),
    'a place with zero surviving events gets no score row');

  const geos = Object.fromEntries((await db.query(
    `SELECT geo_type || ':' || geo_id AS k, heat FROM geo_score`)).rows.map(r => [r.k, r.heat]));
  assert.ok(geos['city:AZ:Gilbert'] > 50, `Gilbert is surging, heat > 50 (got ${geos['city:AZ:Gilbert']})`);
  assert.ok(!('city:AZ:Phoenix' in geos), 'all-excluded Phoenix is a coverage gap — no map row');
  assert.ok(geos['state:AZ'] >= 50, 'AZ inherits its cities’ surge');

  // ── idempotency + watermark ────────────────────────────────────────────
  const snapshot = async () => JSON.stringify({
    dish: (await db.query(`SELECT dish_id, score, rating_count, velocity, badge FROM dish_score ORDER BY dish_id`)).rows,
    place: (await db.query(`SELECT place_id, mode, score, velocity_pct, badge, rank_in_city FROM place_score ORDER BY place_id`)).rows,
    geo: (await db.query(`SELECT geo_type, geo_id, mode, heat FROM geo_score ORDER BY geo_type, geo_id`)).rows,
  });
  const before = await snapshot();

  console.log('[e2e] ── batch run 2 (must read ~nothing, change nothing) ──');
  runBatch();

  // run 2 may legitimately re-read a few overlap-window events; the promise
  // is that doing so changes NOTHING — that is what idempotent means
  assert.strictEqual(await snapshot(), before, 'second run must not change derived rows');
  const runs = (await db.query(
    `SELECT status, events_read FROM batch_run ORDER BY run_id DESC LIMIT 2`)).rows;
  assert.ok(runs.every(r => r.status === 'ok'), 'both runs must finish ok');
  assert.ok(runs[0].events_read <= runs[1].events_read,
    'run 2 must read at most the overlap, never the full window again');

  console.log('\n[e2e] ✓ all promises hold: brigade excluded, surge hot, steady not hot,');
  console.log('[e2e] ✓ fluke unrankable, coverage gaps honest, batch idempotent.');
  await db.end();
}

main().catch(err => { console.error('[e2e] FAILED:', err.message); process.exit(1); });
