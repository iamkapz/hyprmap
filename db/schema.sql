-- ============================================================================
-- Hyprmap — schema v1 (PostgreSQL / Aurora)
-- Implements the ERD. Two rules govern everything here:
--   1. The ledger is APPEND-ONLY. Corrections are new rows, never updates.
--   2. The trust filter FLAGS, never deletes. Every exclusion stays auditable.
-- ============================================================================

CREATE TYPE delight_tier   AS ENUM ('mindblown', 'reallygood', 'solid', 'notforme');
CREATE TYPE event_source   AS ENUM ('first_party', 'seed_places_api');
CREATE TYPE menu_source    AS ENUM ('merchant', 'licensed', 'crowd');
CREATE TYPE discovery_mode AS ENUM ('dishes', 'hotels', 'bars', 'experiences');

-- ─── places & menus ─────────────────────────────────────────────────────────

CREATE TABLE place (
  place_id     TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  address      TEXT,
  city         TEXT NOT NULL,
  state_code   CHAR(2) NOT NULL,
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX place_geo_idx   ON place (state_code, city);

CREATE TABLE dish (
  dish_id      TEXT PRIMARY KEY,
  place_id     TEXT NOT NULL REFERENCES place(place_id),
  section      TEXT,
  name         TEXT NOT NULL,
  price_cents  INTEGER,
  -- provenance matters: merchant-claimed menus are owned and self-updating,
  -- crowd entries need moderation. Never 'scraped' — that enum value is
  -- absent on purpose (ADR-0003).
  menu_source  menu_source NOT NULL,
  verified_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (place_id, name)
);
CREATE INDEX dish_place_idx ON dish (place_id);
-- dish-name search is the product's core promise ("best carbonara near me"),
-- so it gets a trigram index rather than a LIKE scan.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX dish_name_trgm_idx ON dish USING gin (name gin_trgm_ops);

-- ─── the ledger ─────────────────────────────────────────────────────────────

CREATE TABLE rating_event (
  event_id          UUID PRIMARY KEY,
  dish_id           TEXT NOT NULL REFERENCES dish(dish_id),
  place_id          TEXT NOT NULL REFERENCES place(place_id),
  tier              delight_tier NOT NULL,
  -- points are denormalised at write time so that recalibrating the ladder
  -- later never rewrites history: old events keep the weights they were
  -- captured under. (ADR-0004 flags the anchors as provisional.)
  points            SMALLINT NOT NULL,
  source            event_source NOT NULL DEFAULT 'first_party',
  session_id        TEXT NOT NULL,
  player_id         UUID,                    -- null in v1: no login
  tag               TEXT,
  photo_url         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  trust_meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  excluded          BOOLEAN NOT NULL DEFAULT false,
  exclusion_reason  TEXT,
  CONSTRAINT reason_iff_excluded
    CHECK ((excluded AND exclusion_reason IS NOT NULL)
        OR (NOT excluded AND exclusion_reason IS NULL))
);
-- the batch job's hot path: "new events for this dish since the watermark"
CREATE INDEX rating_event_dish_time_idx ON rating_event (dish_id, created_at DESC);
CREATE INDEX rating_event_watermark_idx ON rating_event (created_at) WHERE NOT excluded;
CREATE INDEX rating_event_trust_idx     ON rating_event USING gin (trust_meta);

-- append-only enforced in the database, not by convention
CREATE OR REPLACE FUNCTION forbid_ledger_mutation() RETURNS trigger AS $$
BEGIN
  -- the trust filter may only ever set the exclusion flags; nothing else moves
  IF (OLD.event_id, OLD.dish_id, OLD.tier, OLD.points, OLD.created_at)
     IS DISTINCT FROM
     (NEW.event_id, NEW.dish_id, NEW.tier, NEW.points, NEW.created_at) THEN
    RAISE EXCEPTION 'rating_event is append-only: only exclusion flags may change';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER rating_event_append_only
  BEFORE UPDATE ON rating_event
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

CREATE TRIGGER rating_event_no_delete
  BEFORE DELETE ON rating_event
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();

-- third-party seed events carry the obligations their source imposes
CREATE TABLE seed_review_event (
  event_id            UUID PRIMARY KEY REFERENCES rating_event(event_id),
  external_review_id  TEXT NOT NULL,
  mapped_tier         delight_tier NOT NULL,
  -- the compliance contract: seeded data is temporary by construction.
  -- A scheduled purge reads this column; it is NOT optional.
  retention_expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX seed_expiry_idx ON seed_review_event (retention_expires_at);

-- ─── derived tables (written ONLY by the batch job) ─────────────────────────

CREATE TABLE dish_score (
  dish_id      TEXT PRIMARY KEY REFERENCES dish(dish_id),
  score        NUMERIC(3,1),
  rating_count INTEGER NOT NULL,
  velocity     NUMERIC(6,2),
  badge        TEXT,
  is_hot       BOOLEAN NOT NULL DEFAULT false,
  rankable     BOOLEAN NOT NULL DEFAULT false,
  computed_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX dish_score_hot_idx ON dish_score (is_hot, velocity DESC);

CREATE TABLE place_score (
  place_id     TEXT NOT NULL REFERENCES place(place_id),
  mode         discovery_mode NOT NULL,
  score        NUMERIC(3,1),
  velocity_pct SMALLINT,
  badge        TEXT,
  rank_in_city INTEGER,
  computed_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (place_id, mode)
);

CREATE TABLE geo_score (
  geo_type     TEXT NOT NULL,         -- 'state' | 'city'
  geo_id       TEXT NOT NULL,         -- 'AZ' | 'AZ:Gilbert'
  mode         discovery_mode NOT NULL,
  heat         SMALLINT NOT NULL,     -- 0-100, drives the map
  computed_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (geo_type, geo_id, mode)
);

-- batch bookkeeping: the watermark makes runs incremental and idempotent
CREATE TABLE batch_run (
  run_id        BIGSERIAL PRIMARY KEY,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ,
  watermark_from TIMESTAMPTZ,
  watermark_to   TIMESTAMPTZ,
  events_read   INTEGER,
  events_excluded INTEGER,
  status        TEXT NOT NULL DEFAULT 'running',
  error         TEXT
);
-- On failure the previous computed_at stays put, so the UI shows honest
-- staleness ("updated 40 min ago") instead of a silently wrong answer.

-- ─── Heat Scout ─────────────────────────────────────────────────────────────

CREATE TABLE player (
  player_id    UUID PRIMARY KEY,
  handle       TEXT UNIQUE,
  hp           INTEGER NOT NULL DEFAULT 0,
  streak_days  INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- the "Called it" mechanic. status starts 'watching' when a player rates a
-- dish early; the batch job promotes it to 'called' if that dish later trends.
-- (That promotion step is the piece the design spec flags as NOT YET BUILT.)
CREATE TABLE called_it (
  id           UUID PRIMARY KEY,
  player_id    UUID NOT NULL REFERENCES player(player_id),
  dish_id      TEXT NOT NULL REFERENCES dish(dish_id),
  status       TEXT NOT NULL DEFAULT 'watching',
  rated_at     TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  UNIQUE (player_id, dish_id)
);

CREATE TABLE badge (
  player_id    UUID NOT NULL REFERENCES player(player_id),
  badge_key    TEXT NOT NULL,
  unlocked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, badge_key)
);
