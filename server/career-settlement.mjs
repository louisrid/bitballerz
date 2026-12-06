import { settleDue, RULES, restoreDivisionTable } from './career.mjs';
import { restorePlayerHistory } from './journey.mjs';
import { initialiseWaveRewards } from './wave-rewards.mjs';
import {applyRequestedRebalance} from './account-rebalance.mjs';

export async function restoreCareerHistory(state,tx,account,catalogue){
  await restoreDivisionTable(state,account,catalogue,tx);
  if (state.peakEloMilli === undefined && tx.historicPeak) {
    initialiseWaveRewards(state,await tx.historicPeak());
  }
  if (state.performance && !state.performance.historyVersion && tx.recentPlayerFixtures) {
    restorePlayerHistory(state,await tx.recentPlayerFixtures());
  }
}

export async function settleCareer(state,tx,account,catalogue,now,options){
  const records=settleDue(state,account,catalogue,now,options);
  for(const record of records)await tx.addFixture(record);
  return records.length;
}

export async function settleOfflineCareers({store,accounts,catalogue,clock=Date.now,budgetMs=18000,accountLimit=48,simulate,accountRebalance=false}){
  const now=clock(), cutoff=Math.floor(now/RULES.slotMs)-1;
  const start=performance.now();
  const due=await store.dueAccounts(cutoff,accountLimit,[...accounts.keys()]);
  let careers=0,fixtures=0,failures=0;
  for(const id of due){
    if(performance.now()-start>=budgetMs)break;
    const account=accounts.get(id);
    if(!account)continue;
    try{
      let adjustment=null;
      fixtures+=await store.transact(id,()=>{throw Error('Scheduled career disappeared.');},async(state,tx)=>{
        await restoreCareerHistory(state,tx,account,catalogue);
        const settled=await settleCareer(state,tx,account,catalogue,now,{
          limit:8,budgetMs:Math.max(1,Math.min(3500,budgetMs-(performance.now()-start))),simulate
        });
        if(accountRebalance)adjustment=await applyRequestedRebalance(state,tx,account,catalogue,now);
        return settled;
      });
      if(adjustment)console.info('bitballerz account rebalance committed',JSON.stringify(adjustment));
      careers++;
    }catch(error){
      failures++;
      console.error('Offline settlement failed',error.name);
    }
  }
  return {careers,fixtures,failures,selected:due.length};
}
