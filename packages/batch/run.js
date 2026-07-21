#!/usr/bin/env node
/**
 * The 15-minute batch run. Orchestrates only — every formula lives in
 * @hyprmap/engine. See docs/diagrams/lld.png for the pipeline.
 *
 * Contract:
 *   - one transaction; any throw rolls the whole run back
 *   - watermark-bounded, with a 60s OVERLAP: an event whose transaction began
 *     before the previous cutoff but committed after it has a created_at
 *     inside the already-read window and would otherwise be skipped forever.
 *     Re-reading the overlap is free because every write is idempotent.
 *   - idempotent: derived rows are UPSERTed, so re-running is always safe
 *   - on failure the previous computed_at stays put ("stale beats wrong");
 *     the run claim + failure record live OUTSIDE the transaction so a
 *     rolled-back run still leaves an auditable batch_run row
 */
const { Client } = require('pg');
const engine = require('../engine/src');

const WATERMARK_OVERLAP_MS = 60_000;
// v1 captures dishes only; other modes activate with their capture surfaces
const MODE = 'dishes';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const db = new Client({ connectionString: url });
  await db.connect();

  // 1. claim run — outside the transaction, so failures stay recorded
  const claim = await db.query(
    `INSERT INTO batch_run (status) VALUES ('running') RETURNING run_id`);
  const runId = claim.rows[0].run_id;
  console.log(`[batch] run ${runId} start`);

  try {
    await db.query('BEGIN');

    // 2. watermark — last successful cutoff, minus the overlap
    const wm = await db.query(
      `SELECT coalesce(max(watermark_to), 'epoch'::timestamptz) AS wm_from
         FROM batch_run WHERE status = 'ok'`);
    const from = new Date(Math.max(0, wm.rows[0].wm_from.getTime() - WATERMARK_OVERLAP_MS));
    const to = (await db.query('SELECT now() AS now')).rows[0].now;

    // 3. pull events in (from, to] — including already-flagged overlap rows,
    //    so the cluster rule sees the full window when it recomputes
    const pulled = await db.query(
      `SELECT event_id, dish_id, place_id, tier,
              (extract(epoch FROM created_at) * 1000)::bigint AS created_at,
              trust_meta, excluded, exclusion_reason
         FROM rating_event
        WHERE created_at > $1 AND created_at <= $2`, [from, to]);
    const events = pulled.rows.map(r => ({ ...r, created_at: Number(r.created_at) }));
    console.log(`[batch] ${events.length} events in (${from.toISOString()}, ${to.toISOString()}]`);

    // 4. trust — engine decides; we persist only flags that changed.
    //    (The append-only trigger enforces that nothing else CAN change.)
    const filtered = engine.applyTrustFilter(events);
    let flagsChanged = 0;
    for (let i = 0; i < filtered.length; i++) {
      const was = events[i], now = filtered[i];
      if (was.excluded !== now.excluded || was.exclusion_reason !== now.exclusion_reason) {
        await db.query(
          `UPDATE rating_event SET excluded = $2, exclusion_reason = $3 WHERE event_id = $1`,
          [now.event_id, now.excluded, now.exclusion_reason]);
        flagsChanged++;
      }
    }
    const audit = engine.auditSummary(filtered);
    console.log(`[batch] trust: ${audit.excluded}/${audit.total} excluded`,
      audit.byReason, `(${flagsChanged} flags changed)`);

    // 5. score — full non-excluded history for TOUCHED dishes only
    const dishIds = [...new Set(filtered.map(e => e.dish_id))];
    if (dishIds.length) {
      const hist = await db.query(
        // tier::text — node-postgres has no parser for arrays of a custom enum
        // type and would return the raw string "{mindblown,...}" instead of an
        // array; casting to text yields a text[] the driver parses correctly.
        `SELECT dish_id,
                array_agg(tier::text ORDER BY created_at) AS tiers,
                array_agg((extract(epoch FROM created_at) * 1000)::bigint ORDER BY created_at) AS ts
           FROM rating_event
          WHERE dish_id = ANY($1) AND NOT excluded
          GROUP BY dish_id`, [dishIds]);
      for (const row of hist.rows) {
        const s = engine.summarize({
          dish_id: row.dish_id, tiers: row.tiers, timestamps: row.ts.map(Number),
        }, to.getTime());
        await db.query(
          `INSERT INTO dish_score (dish_id, score, rating_count, velocity, badge, is_hot, rankable, computed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (dish_id) DO UPDATE SET
             score = EXCLUDED.score, rating_count = EXCLUDED.rating_count,
             velocity = EXCLUDED.velocity, badge = EXCLUDED.badge,
             is_hot = EXCLUDED.is_hot, rankable = EXCLUDED.rankable,
             computed_at = EXCLUDED.computed_at`,
          [s.dish_id, s.score, s.count, s.velocity, s.badge, s.badge === 'hot', s.rankable, to]);
      }
      // a dish whose remaining history is empty (everything excluded) keeps
      // its old row and old computed_at: stale beats wrong, and the freshness
      // stamp stays honest about when it was last computable
      console.log(`[batch] scored ${hist.rows.length}/${dishIds.length} touched dishes`);
    }

    // 6. rollups — whole cohorts for every affected city, so rank shifts
    //    land on untouched places too; then state heat above them
    const cities = await db.query(
      `SELECT DISTINCT p.state_code, p.city
         FROM place p WHERE p.place_id = ANY($1)`,
      [[...new Set(filtered.map(e => e.place_id))]]);

    for (const { state_code, city } of cities.rows) {
      const cohort = await db.query(
        `SELECT p.place_id, r.dish_id, r.tier,
                (extract(epoch FROM r.created_at) * 1000)::bigint AS ts
           FROM rating_event r JOIN place p USING (place_id)
          WHERE p.state_code = $1 AND p.city = $2 AND NOT r.excluded`,
        [state_code, city]);

      // group city events place → dish; the engine does the rest
      const byPlace = new Map();
      for (const r of cohort.rows) {
        if (!byPlace.has(r.place_id)) byPlace.set(r.place_id, new Map());
        const dishes = byPlace.get(r.place_id);
        if (!dishes.has(r.dish_id)) dishes.set(r.dish_id, { tiers: [], timestamps: [] });
        dishes.get(r.dish_id).tiers.push(r.tier);
        dishes.get(r.dish_id).timestamps.push(Number(r.ts));
      }

      const summaries = [...byPlace.entries()].map(([place_id, dishes]) => ({
        place_id, ...engine.placeSummary([...dishes.values()], to.getTime()),
      }));
      const ranked = engine.rankPlaces(summaries);
      for (const p of ranked) {
        await db.query(
          `INSERT INTO place_score (place_id, mode, score, velocity_pct, badge, rank_in_city, computed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (place_id, mode) DO UPDATE SET
             score = EXCLUDED.score, velocity_pct = EXCLUDED.velocity_pct,
             badge = EXCLUDED.badge, rank_in_city = EXCLUDED.rank_in_city,
             computed_at = EXCLUDED.computed_at`,
          [p.place_id, MODE, p.score, p.velocity_pct, p.badge, p.rank_in_city, to]);
      }

      // zero surviving events = a coverage gap, not a verdict: no geo row,
      // rather than a fake "neutral 50" glow on the map
      const cityTs = cohort.rows.map(r => Number(r.ts));
      if (cityTs.length) {
        await upsertGeo(db, 'city', `${state_code}:${city}`, engine.geoHeat(cityTs, to.getTime()), to);
      }
      console.log(`[batch] rolled up ${state_code}:${city} — ${ranked.length} places`);
    }

    for (const state of [...new Set(cities.rows.map(c => c.state_code))]) {
      const st = await db.query(
        `SELECT (extract(epoch FROM r.created_at) * 1000)::bigint AS ts
           FROM rating_event r JOIN place p USING (place_id)
          WHERE p.state_code = $1 AND NOT r.excluded
            AND r.created_at > $2::timestamptz - interval '60 days'`, [state, to]);
      if (st.rows.length) {
        await upsertGeo(db, 'state', state, engine.geoHeat(st.rows.map(r => Number(r.ts)), to.getTime()), to);
      }
    }

    // 7. called-it promotion — NOT YET BUILT (LOOP-3). Stubbed, not hidden.
    console.log('[batch] step 7 (called-it promotion): not built yet — LOOP-3');

    // 8. commit — watermark advances atomically with the derived rows
    await db.query(
      `UPDATE batch_run SET status = 'ok', finished_at = now(),
              watermark_from = $2, watermark_to = $3,
              events_read = $4, events_excluded = $5
        WHERE run_id = $1`,
      [runId, from, to, events.length, audit.excluded]);
    await db.query('COMMIT');
    console.log(`[batch] run ${runId} ok — watermark → ${to.toISOString()}`);
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    await db.query(
      `UPDATE batch_run SET status = 'failed', finished_at = now(), error = $2
        WHERE run_id = $1`, [runId, String(err.message)]).catch(() => {});
    throw err;
  } finally {
    await db.end();
  }
}

async function upsertGeo(db, geoType, geoId, heat, computedAt) {
  await db.query(
    `INSERT INTO geo_score (geo_type, geo_id, mode, heat, computed_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (geo_type, geo_id, mode) DO UPDATE SET
       heat = EXCLUDED.heat, computed_at = EXCLUDED.computed_at`,
    [geoType, geoId, MODE, heat, computedAt]);
}

main().catch(err => {
  console.error('[batch] failed:', err.message);
  console.error('[batch] previous computed_at preserved — UI shows honest staleness');
  process.exitCode = 1;
});
