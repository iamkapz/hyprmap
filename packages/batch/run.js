#!/usr/bin/env node
/**
 * The 15-minute batch run. Orchestrates only — every formula lives in
 * @hyprmap/engine. See docs/diagrams/lld.png for the pipeline.
 *
 * Contract:
 *   - one transaction; any throw rolls the whole run back
 *   - watermark-bounded: only events since the last successful run
 *   - idempotent: derived rows are UPSERTed, so re-running is always safe
 *   - on failure the previous computed_at stays put ("stale beats wrong")
 *
 * STATUS: scaffold. The steps are stubbed in order so the shape is reviewable
 * before the Postgres client is wired. Do not schedule this until step 3+
 * are implemented — batch.yml is disabled until then.
 */
const engine = require('../engine/src');

async function main() {
  const startedAt = new Date();
  console.log(`[batch] start ${startedAt.toISOString()}`);

  // 1. claim run   → INSERT batch_run (status='running')
  // 2. watermark   → SELECT max(watermark_to) FROM batch_run WHERE status='ok'
  // 3. pull events → SELECT * FROM rating_event WHERE created_at > watermark
  // 4. trust       → engine.applyTrustFilter(events)  ... UPDATE excluded flags
  // 5. score       → engine.summarize(dish) per touched dish → UPSERT dish_score
  // 6. rollups     → dish → place_score → geo_score (0-100 heat)
  // 7. called-it   → promote watching → called   [NOT YET BUILT]
  // 8. commit      → stamp computed_at, batch_run status='ok'

  console.log('[batch] engine loaded:', Object.keys(engine).length, 'exports');
  console.log('[batch] NOT IMPLEMENTED — scaffold only. See docs/diagrams/lld.png');
  process.exitCode = 0;
}

main().catch(err => {
  console.error('[batch] failed:', err.message);
  console.error('[batch] previous computed_at preserved — UI shows honest staleness');
  process.exitCode = 1;
});
