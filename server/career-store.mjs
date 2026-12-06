// Atomic per-account PostgreSQL transactions; immutable fixture and command ledgers.
export function postgresCareerStore(pool){
 return {
 async activity(ids){
  if(!ids.length)return new Map();
  const r=await pool.query("SELECT account_id,(state->>'lastSeenAt')::bigint AS seen FROM bb_career WHERE account_id=ANY($1::text[])",[ids]);
  return new Map(r.rows.map(row=>[row.account_id,Number(row.seen)||0]));
 },
 async touchActivity(id,now){
  await pool.query("UPDATE bb_career SET state=jsonb_set(state,'{lastSeenAt}',to_jsonb($2::bigint),true) WHERE account_id=$1 AND COALESCE((state->>'lastSeenAt')::bigint,0)<$2::bigint-15000",[id,now]);
 },
 async friendMatches(id){
  const r=await pool.query("SELECT state FROM bb_friend_match WHERE challenger=$1 OR opponent=$1 ORDER BY created_at DESC LIMIT 40",[id]);
  return r.rows.map(row=>row.state);
 },
 async readFriendMatch(id){
  const r=await pool.query("SELECT state FROM bb_friend_match WHERE id=$1",[id]);return r.rows[0]?.state??null;
 },
 async friendPair(a,b,operation){
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout = '10s'");
   await client.query("SET LOCAL statement_timeout = '20s'");
   for(const id of [a,b].sort())await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['bb-friend:'+id]);
   const tx={
    async match(id){const r=await client.query("SELECT state FROM bb_friend_match WHERE id=$1 FOR UPDATE",[id]);return r.rows[0]?.state??null;},
    async activeMatches(now){const r=await client.query("SELECT state FROM bb_friend_match WHERE (challenger=ANY($1::text[]) OR opponent=ANY($1::text[])) AND ((state->>'status'='pending' AND (state->>'expiresAt')::bigint>$2) OR (state->>'status'='accepted' AND (state->>'endAt')::bigint>$2))",[[a,b],now]);return r.rows.map(row=>row.state);},
    async career(id){const r=await client.query("SELECT state FROM bb_career WHERE account_id=$1",[id]);return r.rows[0]?.state??null;},
    async save(room){await client.query("INSERT INTO bb_friend_match(id,challenger,opponent,state,created_at) VALUES($1,$2,$3,$4::jsonb,to_timestamp($5::double precision/1000)) ON CONFLICT(id) DO UPDATE SET state=excluded.state",[room.id,room.from.id,room.to.id,JSON.stringify(room),room.createdAt]);}
   };
   const result=await operation(tx);await client.query('COMMIT');return result;
  }catch(e){try{await client.query('ROLLBACK')}catch{}throw e}finally{client.release()}
 },
 async readCareer(id){
  const result=await pool.query('SELECT state FROM bb_career WHERE account_id=$1',[id]);
  return result.rows[0]?.state??null;
 },
 async levelStats(ids){
  if(!ids.length)return new Map();
  const result=await pool.query("SELECT account_id, state->'stats' AS stats FROM bb_career WHERE account_id=ANY($1::text[])",[ids]);
  return new Map(result.rows.map(row=>[row.account_id,row.stats??{}]));
 },
 async ratings(ids){
  if(!ids.length)return new Map();
  const result=await pool.query("SELECT account_id, (state->>'eloMilli')::bigint AS rating FROM bb_career WHERE account_id=ANY($1::text[])",[ids]);
  return new Map(result.rows.map(row=>[row.account_id,Number(row.rating)]));
 },
 async dueAccounts(beforeSlot,limit,accountIds){
  if(!accountIds.length)return [];
  const result=await pool.query(`SELECT account_id FROM bb_career
    WHERE (state->>'lastSettledSlot')::bigint < $1 AND COALESCE(state->>'awaitingXI','false') <> 'true' AND account_id=ANY($3::text[])
    ORDER BY updated_at,account_id LIMIT $2`,[beforeSlot,limit,accountIds]);
  return result.rows.map(row=>row.account_id);
 },
 async markOfflinePreview(sourceSite){
  await pool.query('INSERT INTO bb_offline_preview(source_site) VALUES ($1) ON CONFLICT DO NOTHING',[sourceSite]);
 },
 async mirrorOfflineAccount(accountStore,account){
  await pool.query(`INSERT INTO bb_offline_account(account_id,account_store,account) VALUES ($1,$2,$3::jsonb)
   ON CONFLICT (account_id) DO UPDATE SET account_store=excluded.account_store,account=excluded.account,updated_at=now()
   WHERE bb_offline_account.account IS DISTINCT FROM excluded.account
    OR bb_offline_account.account_store IS DISTINCT FROM excluded.account_store`,
   [account.id,accountStore,JSON.stringify(account)]);
 },
 async offlineAccounts(accountStore){
  const result=await pool.query('SELECT account FROM bb_offline_account WHERE account_store=$1',[accountStore]);
  return new Map(result.rows.map(({account})=>[account.id,account]));
 },
 async isOfflinePreview(sourceSite){
  const result=await pool.query('SELECT 1 FROM bb_offline_preview WHERE source_site=$1',[sourceSite]);
  return result.rows.length>0;
 },
 async transact(accountId,initialise,operation){
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query("SET LOCAL lock_timeout = '15s'");
   await client.query("SET LOCAL statement_timeout = '25s'");
   const existing=await client.query('SELECT state FROM bb_career WHERE account_id=$1 FOR UPDATE',[accountId]);
   let state=existing.rows[0]?.state;
   if(!state){
    await client.query('INSERT INTO bb_career(account_id,state) VALUES ($1,$2::jsonb) ON CONFLICT (account_id) DO NOTHING',[accountId,JSON.stringify(initialise())]);
    const row=await client.query('SELECT state FROM bb_career WHERE account_id=$1 FOR UPDATE',[accountId]);state=row.rows[0].state;
   }
   const tx={
    async historicPeak(){
     const result=await client.query(`SELECT max(greatest((record->>'eloBeforeMilli')::bigint,
        (record->>'eloAfterMilli')::bigint)) AS rating FROM bb_career_fixture WHERE account_id=$1`,[accountId]);
     return Number(result.rows[0]?.rating??0);
    },
    async divisionFixtures(division,seasonStart){
     const result=await client.query(`SELECT slot::integer, record->>'opponent' AS opponent, record->'score' AS score,
        record #>> '{recipe,fixture,teams,1,id}' AS "opponentId"
        FROM bb_career_fixture WHERE account_id=$1 AND record->>'divisionBefore'=$2
        AND slot >= GREATEST(COALESCE($3::bigint,0),COALESCE((SELECT max(slot)+1 FROM bb_career_fixture
          WHERE account_id=$1 AND record->>'divisionBefore' IS DISTINCT FROM record->>'divisionAfter'),0))
        ORDER BY slot`,[accountId,division,seasonStart]);
     return result.rows;
    },
    async recentPlayerFixtures(){
     const result=await client.query(`SELECT slot::integer, record->>'opponent' AS opponent, record->'score' AS score,
        record #> '{performance,players}' AS players,
        jsonb_path_query_array(record, '$.recipe.fixture.teams[0].players[*].role') AS roles
        FROM bb_career_fixture WHERE account_id=$1 ORDER BY slot DESC LIMIT 80`,[accountId]);
     return result.rows;
    },
    async authorisedRebalanceTarget(target){
     if(!['louis','mxi'].includes(target))return false;
     const r=await client.query("SELECT a.account_id FROM bb_offline_account a JOIN bb_career c ON c.account_id=a.account_id WHERE a.account_store='bitballerz-accounts-v2' AND (lower(a.account->>'username')=$1 OR ($1='mxi' AND lower(a.account->>'club')=$1))",[target]);
     return r.rows.length===1&&r.rows[0].account_id===accountId;
    },
    async receipt(id){const r=await client.query('SELECT action,receipt FROM bb_career_command WHERE account_id=$1 AND command_id=$2',[accountId,id]);return r.rows[0]||null;},
    async addReceipt(id,action,receipt){await client.query('INSERT INTO bb_career_command(account_id,command_id,action,receipt) VALUES ($1,$2,$3,$4::jsonb)',[accountId,id,action,JSON.stringify(receipt)]);},
    async addFixture(record){await client.query('INSERT INTO bb_career_fixture(account_id,slot,record) VALUES ($1,$2,$3::jsonb)',[accountId,record.slot,JSON.stringify(record)]);}
   };
   const result=await operation(state,tx);
   await client.query('UPDATE bb_career SET state=$2::jsonb,updated_at=now() WHERE account_id=$1',[accountId,JSON.stringify(state)]);
   await client.query('COMMIT');return result;
  }catch(e){try{await client.query('ROLLBACK')}catch{}throw e}finally{client.release()}
 }};
}
