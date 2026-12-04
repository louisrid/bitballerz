-- Public club details copied by the game preview when a signed-in club syncs,
-- so the offline worker can settle careers without reading the game site's
-- account store or holding an account-wide credential.
CREATE TABLE IF NOT EXISTS bb_offline_account (
  account_id text PRIMARY KEY,
  account_store text NOT NULL,
  account jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bb_offline_account_store_idx ON bb_offline_account (account_store);
