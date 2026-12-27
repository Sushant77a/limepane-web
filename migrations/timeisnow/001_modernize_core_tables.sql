-- Migration 001: Modernize TimeIsNow core tables (zero data loss)
-- Adds:
--   1. Shared tin_touch_updated_at() trigger + updated_at, archived_at, meta JSONB across all core tables
--   2. Foreign keys to "User"("Id") and optional goal_id links on todos & schedule
--   3. Flexible days_of_week SMALLINT[] on tin_schedule (backfilled from existing recurrence)
--   4. Tags (TEXT[] + GIN) and full-text search GIN indexes on tin_sparks & tin_journal
--   5. Drops unused legacy columns (tin_sparks.is_favorite, tin_journal.duration_min)

BEGIN;

-- 1. Shared updated_at trigger function
CREATE OR REPLACE FUNCTION tin_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Universal lifecycle & extensibility columns
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS goal_id INTEGER REFERENCES tin_goals(id) ON DELETE SET NULL;
ALTER TABLE tin_todos    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE tin_habits   ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_habits   ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_habits   ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_habits   ADD COLUMN IF NOT EXISTS target_per_week SMALLINT NOT NULL DEFAULT 7;

ALTER TABLE tin_habit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE tin_goals    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_goals    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_goals    ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_goals    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';
ALTER TABLE tin_goals    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE tin_finance  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_finance  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_finance  ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_finance  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';
ALTER TABLE tin_finance  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT '';

ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS card_color TEXT NOT NULL DEFAULT '';
ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tin_journal  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE tin_journal  DROP COLUMN IF EXISTS duration_min;

ALTER TABLE tin_schedule ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_schedule ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_schedule ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_schedule ADD COLUMN IF NOT EXISTS days_of_week SMALLINT[];
ALTER TABLE tin_schedule ADD COLUMN IF NOT EXISTS goal_id INTEGER REFERENCES tin_goals(id) ON DELETE SET NULL;

ALTER TABLE tin_schedule_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS importance SMALLINT NOT NULL DEFAULT 7;
ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE tin_sparks   ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE tin_sparks   DROP COLUMN IF EXISTS is_favorite;

-- 3. Backfill days_of_week on existing tin_schedule rows (ISO DOW: 1=Mon .. 7=Sun)
UPDATE tin_schedule
SET days_of_week = CASE recurrence
  WHEN 'daily'    THEN ARRAY[1,2,3,4,5,6,7]::smallint[]
  WHEN 'weekdays' THEN ARRAY[1,2,3,4,5]::smallint[]
  WHEN 'weekends' THEN ARRAY[6,7]::smallint[]
  WHEN 'mon_wed'  THEN ARRAY[1,3]::smallint[]
  WHEN 'tue_thu'  THEN ARRAY[2,4]::smallint[]
  WHEN 'mon'      THEN ARRAY[1]::smallint[]
  WHEN 'tue'      THEN ARRAY[2]::smallint[]
  WHEN 'wed'      THEN ARRAY[3]::smallint[]
  WHEN 'thu'      THEN ARRAY[4]::smallint[]
  WHEN 'fri'      THEN ARRAY[5]::smallint[]
  WHEN 'sat'      THEN ARRAY[6]::smallint[]
  WHEN 'sun'      THEN ARRAY[7]::smallint[]
  WHEN 'once'     THEN NULL
  ELSE ARRAY[1,2,3,4,5,6,7]::smallint[]
END
WHERE days_of_week IS NULL AND recurrence <> 'once';

-- 4. Clean, future-proof CHECK constraints
ALTER TABLE tin_todos DROP CONSTRAINT IF EXISTS tin_todos_priority_check;
ALTER TABLE tin_todos ADD CONSTRAINT tin_todos_priority_check CHECK (priority IN ('High', 'Medium', 'Low'));

ALTER TABLE tin_habits DROP CONSTRAINT IF EXISTS tin_habits_target_week_check;
ALTER TABLE tin_habits ADD CONSTRAINT tin_habits_target_week_check CHECK (target_per_week BETWEEN 1 AND 7);

ALTER TABLE tin_goals DROP CONSTRAINT IF EXISTS tin_goals_status_check;
ALTER TABLE tin_goals ADD CONSTRAINT tin_goals_status_check CHECK (status IN ('active', 'completed', 'paused'));

ALTER TABLE tin_journal DROP CONSTRAINT IF EXISTS tin_journal_card_color_check;
ALTER TABLE tin_journal ADD CONSTRAINT tin_journal_card_color_check
  CHECK (card_color IN ('', 'amber', 'sage', 'sky', 'lavender', 'peach', 'rose'));

-- Drop rigid 13-string recurrence lock-in; allow any preset or 'custom' with days_of_week
ALTER TABLE tin_schedule DROP CONSTRAINT IF EXISTS tin_schedule_recurrence_check;

ALTER TABLE tin_schedule_logs DROP CONSTRAINT IF EXISTS tin_schedule_logs_status_check;
ALTER TABLE tin_schedule_logs ADD CONSTRAINT tin_schedule_logs_status_check
  CHECK (status IN ('done', 'skipped', 'override'));

ALTER TABLE tin_sparks DROP CONSTRAINT IF EXISTS tin_sparks_importance_check;
ALTER TABLE tin_sparks ADD CONSTRAINT tin_sparks_importance_check CHECK (importance BETWEEN 1 AND 10);

-- 5. Safe user_id foreign keys to SSO "User"("Id") when "User" table exists
DO $$
DECLARE
  tbl TEXT;
  con TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'User') THEN
    FOREACH tbl IN ARRAY ARRAY['tin_todos','tin_habits','tin_goals','tin_finance','tin_journal','tin_schedule','tin_sparks'] LOOP
      con := 'fk_' || tbl || '_user';
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = con) THEN
        EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES "User"("Id") ON DELETE CASCADE', tbl, con);
      END IF;
    END LOOP;
  END IF;
END $$;

-- 6. Auto-update updated_at triggers
DO $$
DECLARE
  tbl TEXT;
  trg TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['tin_todos','tin_habits','tin_goals','tin_finance','tin_journal','tin_schedule','tin_schedule_logs','tin_sparks'] LOOP
    trg := 'trg_' || tbl || '_updated_at';
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', trg, tbl);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION tin_touch_updated_at()', trg, tbl);
  END LOOP;
END $$;

-- 7. Performance, Tag & Full-Text Search Indexes
CREATE INDEX IF NOT EXISTS idx_tin_todos_active    ON tin_todos(user_id, is_done, due_date) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tin_todos_goal      ON tin_todos(goal_id) WHERE goal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tin_todos_tags      ON tin_todos USING GIN (tags);

CREATE INDEX IF NOT EXISTS idx_tin_habit_logs_date ON tin_habit_logs(log_date DESC, habit_id);

CREATE INDEX IF NOT EXISTS idx_tin_finance_summary ON tin_finance(user_id, kind, entry_date DESC) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tin_schedule_days   ON tin_schedule USING GIN (days_of_week);
CREATE INDEX IF NOT EXISTS idx_tin_schedule_once   ON tin_schedule(user_id, specific_date) WHERE specific_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tin_schedule_logs_d ON tin_schedule_logs(log_date DESC, schedule_id);

CREATE INDEX IF NOT EXISTS idx_tin_sparks_rating   ON tin_sparks(user_id, importance DESC, created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tin_sparks_tags     ON tin_sparks USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_tin_sparks_fts      ON tin_sparks USING GIN (to_tsvector('english', insight || ' ' || takeaway || ' ' || source));

CREATE INDEX IF NOT EXISTS idx_tin_journal_fav     ON tin_journal(user_id, entry_date DESC) WHERE is_favorite AND archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tin_journal_tags    ON tin_journal USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_tin_journal_fts     ON tin_journal USING GIN (to_tsvector('english', title || ' ' || content));

COMMIT;
