-- One-off developer-authorised game gold credits. No gifting endpoint.
-- Never select preview accounts, ambiguous names or newly-created careers.
WITH requested(username, amount, command_id) AS (
 VALUES ('louis',10000::bigint,'6e694f77-b50f-4b17-9d5a-74d522afaef1'::uuid),
        ('mxi',2000::bigint,'3c6c3665-ac25-41f7-a9bd-d9289229fbc0'::uuid)
), candidates AS (
 SELECT a.account_id,r.amount,r.command_id,
        count(*) OVER (PARTITION BY r.username) AS matches
 FROM requested r
 JOIN bb_offline_account a ON a.account_store='bitballerz-accounts-v2'
   AND (lower(a.account->>'username')=r.username
     OR (r.username='mxi' AND lower(a.account->>'club')='mxi'))
 JOIN bb_career c ON c.account_id=a.account_id
), locked AS (
 SELECT c.account_id,k.amount,k.command_id
 FROM candidates k JOIN bb_career c ON c.account_id=k.account_id
 WHERE k.matches=1
 ORDER BY c.account_id
 FOR UPDATE OF c
), credits AS (
 INSERT INTO bb_career_command(account_id,command_id,action,receipt)
 SELECT account_id,command_id,'manual-credit',
        jsonb_build_object('type','manual-credit','gold',amount)
 FROM locked
 ON CONFLICT (account_id,command_id) DO NOTHING
 RETURNING account_id,receipt
), totals AS (
 SELECT account_id,sum((receipt->>'gold')::bigint)::bigint AS amount
 FROM credits GROUP BY account_id
)
UPDATE bb_career c
SET state=jsonb_set(c.state,'{gold}',
     to_jsonb(COALESCE((c.state->>'gold')::bigint,0)+t.amount),true),
    updated_at=now()
FROM totals t WHERE c.account_id=t.account_id;
