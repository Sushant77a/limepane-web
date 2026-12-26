-- TimeIsNow v2: Slim 6-table schema inside personal-postgres / timeisnow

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
  duration_min INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tin_todos_user ON tin_todos(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_habits_user ON tin_habits(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_goals_user ON tin_goals(user_id);
CREATE INDEX IF NOT EXISTS idx_tin_finance_user ON tin_finance(user_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_tin_journal_user ON tin_journal(user_id, entry_date DESC);
