-- ============================================================================
-- Hyprmap — repeatable dev fixtures (BATCH-6)
-- Sample places/dishes/events shaped to exercise every promise the batch
-- makes. Idempotent: deterministic ids + ON CONFLICT DO NOTHING, so loading
-- twice is a no-op. NEVER load into a database holding real ratings.
--
-- The cast:
--   Casa Birria (Gilbert AZ)     "Birria Tacos" surging: 12 ratings packed
--                                into the recent window → should badge hot
--   Old Faithful (Gilbert AZ)    "Pancakes" steady: same rate for 55 days
--                                → must NOT be hot (the whole thesis)
--   Hype House (Phoenix AZ)      "Gold Latte" brigaded: 5 young accounts on
--                                2 devices in 30 min → excluded, plus one
--                                rating from 900km away → excluded
--   Casa Birria                  "Consomé" 2 ratings → below rankable floor
-- ============================================================================

INSERT INTO place (place_id, name, city, state_code, lat, lng) VALUES
  ('fx-casa-birria',  'Casa Birria',        'Gilbert', 'AZ', 33.35, -111.79),
  ('fx-old-faithful', 'Old Faithful Diner', 'Gilbert', 'AZ', 33.36, -111.80),
  ('fx-hype-house',   'Hype House Café',    'Phoenix', 'AZ', 33.45, -112.07)
ON CONFLICT (place_id) DO NOTHING;

INSERT INTO dish (dish_id, place_id, name, menu_source) VALUES
  ('fx-birria-tacos', 'fx-casa-birria',  'Birria Tacos', 'merchant'),
  ('fx-consome',      'fx-casa-birria',  'Consomé',      'merchant'),
  ('fx-pancakes',     'fx-old-faithful', 'Pancakes',     'crowd'),
  ('fx-gold-latte',   'fx-hype-house',   'Gold Latte',   'crowd')
ON CONFLICT (place_id, name) DO NOTHING;

-- Birria Tacos: genuine surge. 12 well-loved ratings inside the last 10 days,
-- distinct established devices, plus 3 old ratings so the prior window is not
-- empty (a fluke-free surge, not a cold start).
INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
SELECT ('aaaaaaaa-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid,
       'fx-birria-tacos', 'fx-casa-birria',
       (ARRAY['mindblown','mindblown','reallygood'])[1 + i % 3]::delight_tier,
       (ARRAY[10, 10, 8])[1 + i % 3],
       'fx-session-b' || i,
       jsonb_build_object('device_id', 'fx-dev-b' || i, 'account_age_hours', 900, 'distance_km', 2),
       now() - (i % 10 || ' days')::interval - (i || ' hours')::interval
FROM generate_series(1, 12) AS i
ON CONFLICT (event_id) DO NOTHING;

INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
SELECT ('aaaaaaaa-0000-0000-0001-' || lpad(i::text, 12, '0'))::uuid,
       'fx-birria-tacos', 'fx-casa-birria', 'reallygood', 8,
       'fx-session-bp' || i,
       jsonb_build_object('device_id', 'fx-dev-bp' || i, 'account_age_hours', 900, 'distance_km', 2),
       now() - ((44 + i * 4) || ' days')::interval
FROM generate_series(1, 3) AS i
ON CONFLICT (event_id) DO NOTHING;

-- Pancakes: beloved forever, arriving at the SAME rate all along. 12 ratings
-- evenly spread over 55 days. Steady lifetime popularity must not read as hot.
INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
SELECT ('bbbbbbbb-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid,
       'fx-pancakes', 'fx-old-faithful', 'reallygood', 8,
       'fx-session-p' || i,
       jsonb_build_object('device_id', 'fx-dev-p' || i, 'account_age_hours', 2000, 'distance_km', 1),
       now() - ((i * 55 / 12) || ' days')::interval - '1 hour'::interval
FROM generate_series(1, 12) AS i
ON CONFLICT (event_id) DO NOTHING;

-- Gold Latte brigade: 5 young accounts, only 2 devices, 30 minutes. The trust
-- filter must exclude every one (clustered_new_accounts).
INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
SELECT ('cccccccc-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid,
       'fx-gold-latte', 'fx-hype-house', 'mindblown', 10,
       'fx-session-g' || i,
       jsonb_build_object('device_id', 'fx-dev-shared' || i % 2, 'account_age_hours', 1, 'distance_km', 3),
       now() - '2 hours'::interval + (i * 6 || ' minutes')::interval
FROM generate_series(1, 5) AS i
ON CONFLICT (event_id) DO NOTHING;

-- One rating phoned in from 900km away: excluded (geo_implausible).
INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
VALUES ('cccccccc-0000-0000-0001-000000000001', 'fx-gold-latte', 'fx-hype-house',
        'mindblown', 10, 'fx-session-far',
        jsonb_build_object('device_id', 'fx-dev-far', 'account_age_hours', 500, 'distance_km', 900),
        now() - '3 hours'::interval)
ON CONFLICT (event_id) DO NOTHING;

-- Consomé: two honest ratings — below MIN_RATINGS_TO_RANK, must not rank.
INSERT INTO rating_event (event_id, dish_id, place_id, tier, points, session_id, trust_meta, created_at)
SELECT ('dddddddd-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid,
       'fx-consome', 'fx-casa-birria', 'solid', 6,
       'fx-session-c' || i,
       jsonb_build_object('device_id', 'fx-dev-c' || i, 'account_age_hours', 700, 'distance_km', 2),
       now() - (i || ' days')::interval
FROM generate_series(1, 2) AS i
ON CONFLICT (event_id) DO NOTHING;
