-- 002_protocols_and_say_yes.sql
-- Adds:
--   1. tin_yes_logs      — "Say YES" weekly bias-to-action log (Social, New, Discomfort, Spontaneous)
--   2. tin_protocols     — Finite 7–30 day Podcast / Book / Experiment routines with daily step checklists
--   3. tin_protocol_logs — Daily per-step check-ins for active protocols

BEGIN;

-- 1. Say YES log
CREATE TABLE IF NOT EXISTS tin_yes_logs (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL DEFAULT 1,
  what        TEXT NOT NULL,
  category    VARCHAR(24) NOT NULL DEFAULT 'Social'
              CHECK (category IN ('Social', 'New', 'Discomfort', 'Spontaneous')),
  feeling     TEXT NOT NULL DEFAULT '',
  entry_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_tin_yes_logs_user_date
  ON tin_yes_logs(user_id, entry_date DESC, id DESC)
  WHERE archived_at IS NULL;

-- 2. Protocols / Experiments (finite podcast or book routines)
CREATE TABLE IF NOT EXISTS tin_protocols (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL DEFAULT 1,
  title         TEXT NOT NULL,
  source        TEXT NOT NULL DEFAULT '',
  source_url    TEXT NOT NULL DEFAULT '',
  duration_days SMALLINT NOT NULL DEFAULT 14 CHECK (duration_days BETWEEN 1 AND 365),
  start_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  accent        VARCHAR(24) NOT NULL DEFAULT 'emerald'
                CHECK (accent IN ('emerald', 'coral', 'sky', 'violet', 'amber', 'lime')),
  steps         JSONB NOT NULL DEFAULT '[]'::jsonb,
  status        VARCHAR(20) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'paused', 'completed', 'archived')),
  spark_id      INTEGER REFERENCES tin_sparks(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at   TIMESTAMPTZ,
  meta          JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_tin_protocols_user_status
  ON tin_protocols(user_id, status, id DESC)
  WHERE archived_at IS NULL;

-- 3. Daily step check-ins per protocol
CREATE TABLE IF NOT EXISTS tin_protocol_logs (
  id          SERIAL PRIMARY KEY,
  protocol_id INTEGER NOT NULL REFERENCES tin_protocols(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL DEFAULT 1,
  log_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  step_id     VARCHAR(32) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (protocol_id, log_date, step_id)
);

CREATE INDEX IF NOT EXISTS idx_tin_protocol_logs_lookup
  ON tin_protocol_logs(user_id, log_date, protocol_id);

-- Attach updated_at trigger if function exists (created in 001_modernize_core_tables.sql)
DO $$
DECLARE tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'tin_set_updated_at') THEN
    FOREACH tbl IN ARRAY ARRAY['tin_yes_logs', 'tin_protocols'] LOOP
      EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION tin_set_updated_at();',
        tbl, tbl
      );
    END LOOP;
  END IF;
END$$;

COMMIT;
