-- Shared private friend fixtures. Career balances and match records stay independent.
CREATE TABLE IF NOT EXISTS bb_friend_match (
 id uuid PRIMARY KEY,
 challenger text NOT NULL,
 opponent text NOT NULL,
 state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (challenger <> opponent)
);
CREATE INDEX IF NOT EXISTS bb_friend_match_challenger ON bb_friend_match(challenger,created_at DESC);
CREATE INDEX IF NOT EXISTS bb_friend_match_opponent ON bb_friend_match(opponent,created_at DESC);
