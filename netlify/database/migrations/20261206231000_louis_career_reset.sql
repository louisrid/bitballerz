-- One-time, owner-requested reset of Louis's production career only.
-- The account, login, club/badge and shared friendships remain intact.
-- Template matches newCareer() in V161 (empty club, ten welcome packs).
DO $reset$
DECLARE
  target_id text;
  matches integer;
  reset_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  reset_id uuid := '6eae15c1-bda7-4ed0-a68a-df36779e0931';
  fresh jsonb := $fresh${"version":1,"accountId":"__ACCOUNT__","createdAt":0,"awaitingXI":true,"formation":"4-3-3","eloMilli":500000,"gold":40000,"starters":[],"ownedIds":[],"lineup":[null,null,null,null,null,null,null,null,null,null,null],"lastSettledSlot":0,"stats":{"played":0,"won":0,"drawn":0,"lost":0,"goalsFor":0,"goalsAgainst":0},"recent":[],"active":null,"journey":{"stage":0,"stageStart":0,"reviewed":false,"qualified":0,"wins":0,"draws":0,"everyMatch":true,"form":[]},"rewards":[{"id":"welcome","title":"welcome pack","gold":0,"packs":10,"packType":"welcome","claimed":true,"claimedAt":0}],"freePacks":10,"welcomePacksRemaining":10,"packsOpened":0,"performance":{"matches":0,"sincePlayed":0,"team":{"goals":0,"assists":0,"shots":0,"onTarget":0,"passes":0,"completed":0,"dribbles":0,"tackles":0,"interceptions":0,"saves":0,"xg":0},"players":{},"historyVersion":1},"freePackTypes":["welcome","welcome","welcome","welcome","welcome","welcome","welcome","welcome","welcome","welcome"],"claimableGold":0,"goldClaimRevision":0,"matchGoldEarned":0,"dailyLogin":{"lastDay":null,"claims":0},"peakEloMilli":500000,"objectiveSlots":{"wins":{"round":0,"base":0,"target":40,"packs":2},"goals":{"round":0,"base":0,"target":100,"packs":2},"signings":{"round":0,"base":0,"target":30,"packs":2}}}$fresh$::jsonb;
  prior jsonb;
BEGIN
  SELECT count(*), min(a.account_id) INTO matches, target_id
  FROM bb_offline_account a
  JOIN bb_career c ON c.account_id=a.account_id
  WHERE a.account_store='bitballerz-accounts-v2'
    AND lower(a.account->>'username')='louis';
  IF matches=0 THEN
    IF EXISTS (SELECT 1 FROM bb_offline_account WHERE account_store='bitballerz-accounts-v2') THEN
      RAISE EXCEPTION 'Requested production career reset: Louis not found';
    END IF;
    RAISE NOTICE 'No production accounts in this database; reset skipped';
    RETURN;
  END IF;
  IF matches<>1 THEN RAISE EXCEPTION 'Requested reset target ambiguous'; END IF;
  SELECT state INTO STRICT prior FROM bb_career WHERE account_id=target_id FOR UPDATE;
  IF prior->>'accountId' IS DISTINCT FROM target_id THEN RAISE EXCEPTION 'Career identity mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM bb_career_command WHERE account_id=target_id AND command_id=reset_id) THEN RETURN; END IF;
  fresh := fresh || jsonb_build_object('accountId',target_id,'createdAt',reset_ms,
       'careerResetAt',reset_ms,'lastSettledSlot',floor(reset_ms::numeric/180000)::bigint-1);
  fresh := jsonb_set(fresh,'{rewards,0,claimedAt}',to_jsonb(reset_ms));
  -- Remove only this career's old fixture and command ledgers; shared friend matches are not deleted.
  DELETE FROM bb_career_fixture WHERE account_id=target_id;
  DELETE FROM bb_career_command WHERE account_id=target_id;
  UPDATE bb_career SET state=fresh,updated_at=now() WHERE account_id=target_id;
  INSERT INTO bb_career_command(account_id,command_id,action,receipt)
  VALUES(target_id,reset_id,'owner-career-reset',jsonb_build_object('type','owner-career-reset',
       'gold',40000,'resetAt',reset_ms,'freePacks',10));
  IF NOT EXISTS(SELECT 1 FROM bb_career WHERE account_id=target_id AND state=fresh)
     OR EXISTS(SELECT 1 FROM bb_career_fixture WHERE account_id=target_id)
     THEN RAISE EXCEPTION 'Career reset verification failed'; END IF;
  RAISE NOTICE 'Louis career reset verified: 40000 gems, zero fixtures, ten welcome packs';
END $reset$;
