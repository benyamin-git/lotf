CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  display_name_norm TEXT NOT NULL,
  card_number TEXT,
  avatar_key TEXT,
  avatar_updated_at TEXT,
  pin_salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  pin_version INTEGER NOT NULL DEFAULT 1,
  removed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX profiles_name_unique ON profiles(display_name_norm) WHERE removed_at IS NULL;

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  from_profile_id TEXT NOT NULL REFERENCES profiles(id),
  to_profile_id TEXT NOT NULL REFERENCES profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 140),
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','declined','cancelled')),
  created_by_profile_id TEXT NOT NULL REFERENCES profiles(id),
  confirmed_by_profile_id TEXT REFERENCES profiles(id),
  reverses_transaction_id TEXT REFERENCES transactions(id),
  request_id TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  CHECK (from_profile_id <> to_profile_id)
);
CREATE UNIQUE INDEX transactions_active_reversal_unique
  ON transactions(reverses_transaction_id)
  WHERE reverses_transaction_id IS NOT NULL AND status IN ('pending','confirmed');
CREATE INDEX transactions_from_idx ON transactions(from_profile_id);
CREATE INDEX transactions_to_idx ON transactions(to_profile_id);
CREATE INDEX transactions_status_idx ON transactions(status);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  requester_profile_id TEXT NOT NULL REFERENCES profiles(id),
  from_profile_id TEXT NOT NULL REFERENCES profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 140),
  status TEXT NOT NULL CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  CHECK (requester_profile_id <> from_profile_id)
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
