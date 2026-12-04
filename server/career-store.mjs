// Atomic per-account PostgreSQL transactions; immutable fixture and command ledgers.
export function postgresCareerStore(pool){
 return {async transact(accountId,initialise,operation){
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
    async recentPlayerFixtures(){
     const result=await client.query(`SELECT slot::integer, record->>'opponent' AS opponent, record->'score' AS score,
        record #> '{performance,players}' AS players,
        jsonb_path_query_array(record, '$.recipe.fixture.teams[0].players[*].role') AS roles
        FROM bb_career_fixture WHERE account_id=$1 ORDER BY slot DESC LIMIT 80`,[accountId]);
     return result.rows;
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
