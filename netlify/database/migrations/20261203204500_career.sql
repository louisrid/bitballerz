-- New isolated career tables. Existing account storage is not modified.
CREATE TABLE IF NOT EXISTS bb_career (
  account_id text PRIMARY KEY,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bb_career_fixture (
  account_id text NOT NULL REFERENCES bb_career(account_id),
  slot bigint NOT NULL,
  record jsonb NOT NULL,
  settled_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, slot)
);
CREATE TABLE IF NOT EXISTS bb_career_command (
  account_id text NOT NULL REFERENCES bb_career(account_id),
  command_id uuid NOT NULL,
  action text NOT NULL,
  receipt jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, command_id)
);
