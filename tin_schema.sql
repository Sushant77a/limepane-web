-- TimeIsNow v2: Baseline bootstrap schema inside personal-postgres / timeisnow
-- Incremental evolutions live in migrations/timeisnow/*.sql (tracked in tin_schema_migrations).

CREATE TABLE IF NOT EXISTS tin_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_todos (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'Personal',
  title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium',
  due_date DATE,
  is_done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_habits (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'Personal',
  title TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_habit_logs (
  habit_id INTEGER NOT NULL REFERENCES tin_habits(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  done BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (habit_id, log_date)
);

CREATE TABLE IF NOT EXISTS tin_goals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'Personal',
  title TEXT NOT NULL,
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  target_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_finance (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'Personal',
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  label TEXT NOT NULL DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_journal (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  mood SMALLINT CHECK (mood BETWEEN 1 AND 5),
  energy SMALLINT CHECK (energy BETWEEN 1 AND 5),
  card_color TEXT NOT NULL DEFAULT '',
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_schedule (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Focus',
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'daily',
  specific_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tin_schedule_logs (
  schedule_id INTEGER NOT NULL REFERENCES tin_schedule(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'done',
  PRIMARY KEY (schedule_id, log_date)
);

CREATE TABLE IF NOT EXISTS tin_sparks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  insight TEXT NOT NULL,
  takeaway TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  lens TEXT NOT NULL DEFAULT 'Mindset',
  importance SMALLINT NOT NULL DEFAULT 7 CHECK (importance BETWEEN 1 AND 10),
  recall_count INTEGER NOT NULL DEFAULT 0,
  last_recalled_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tin_todos_user ON tin_todos(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_habits_user ON tin_habits(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_goals_user ON tin_goals(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_finance_user ON tin_finance(user_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_tin_journal_user ON tin_journal(user_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_tin_schedule_user ON tin_schedule(user_id, start_time);
CREATE INDEX IF NOT EXISTS idx_tin_sparks_user ON tin_sparks(user_id, created_at DESC);
