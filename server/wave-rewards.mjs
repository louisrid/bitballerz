import { ELO_MILESTONES } from '../src/manager-elo.mjs';
import { packKeyForStage,rewardPackKey,ECONOMY_V9_START_MS } from './pack-balance.mjs';
import {ECONOMY_V10_START_MS} from './economy-balance.mjs';
import {PROGRESSION_START_MS,SUPPLY_INTERVAL_MS,SUPPLY_GOLD} from './progression-balance.mjs';

export const UTC_DAY_MS = 86400000;
const conflict = message => Object.assign(new Error(message), {status:409});
const dayAt = now => Math.floor(now / UTC_DAY_MS);

export function initialiseWaveRewards(state, historicPeak=state.eloMilli) {
  state.claimableGold ??= 0;
  state.goldClaimRevision ??= 0;
  state.matchGoldEarned ??= 0;
  state.dailyLogin ??= {lastDay:null,claims:0};
  state.peakEloMilli = Math.max(state.peakEloMilli ?? 0, historicPeak, state.eloMilli);
}

export function unlockEloMilestones(state, division) {
  for (const milestone of ELO_MILESTONES) {
    if (state.peakEloMilli < milestone.rating) break;
    const id = `elo:${milestone.points}`;
    if (state.rewards.some(reward => reward.id === id)) continue;
    state.rewards.push({
      id,title:`${milestone.points.toLocaleString('en-GB')} Elo`,gold:milestone.gold,packs:milestone.packs,
      packType:packKeyForStage(division),claimed:false
    });
  }
}

// A daily reward is earned on a visit, not for days spent offline.
// Unclaimed visits accumulate; each seventh earned daily reward is a pack.
export function dailyLoginOffer(state, now) {
  const day = dayAt(now), login = state.dailyLogin;
  login.lastOfferedDay ??= login.lastDay;
  login.pending ??= 0;
  if (login.lastOfferedDay === null || day > login.lastOfferedDay) {
    login.lastOfferedDay = day;
    login.pending++;
  }
  const packs = Math.floor((login.claims + login.pending) / 7) - Math.floor(login.claims / 7);
  return {day, claimed: login.pending === 0, gold: (login.pending - packs) * 150, packs};
}

export function claimDailyLogin(state, now, day, division) {
  const offer = dailyLoginOffer(state, now);
  if (day !== offer.day) throw conflict('Daily reward changed. Refresh to claim.');
  if (offer.claimed) throw conflict('Today’s reward is already claimed.');
  const login = state.dailyLogin;
  login.lastDay = offer.day;
  login.claims += login.pending;
  login.pending = 0;
  state.gold += offer.gold;
  state.freePacks += offer.packs;
  state.freePackTypes.push(...Array(offer.packs).fill(now>=ECONOMY_V9_START_MS?rewardPackKey(division,now>=ECONOMY_V10_START_MS):packKeyForStage(division)));
  return {type:'daily-login',gold:offer.gold,packs:offer.packs};
}

export function claimMatchGold(state, revision) {
  if (revision !== state.goldClaimRevision || !state.claimableGold) throw conflict('No match earnings to claim.');
  const gold = state.claimableGold;
  state.gold += gold;
  state.claimableGold = 0;
  state.goldClaimRevision++;
  return {type:'match-gold',gold};
}

export function supplyOffer(state,now,division){
 const s=state.supply??={revision:0,lastClaimAt:null};
 const nextAt=s.lastClaimAt===null?PROGRESSION_START_MS:s.lastClaimAt+SUPPLY_INTERVAL_MS;
 return {revision:s.revision,available:now>=nextAt,nextAt,gold:SUPPLY_GOLD[division]??SUPPLY_GOLD[0]};
}
export function claimSupply(state,now,division,revision){
 if(now<PROGRESSION_START_MS)throw conflict('Supply rewards are not available yet.');
 const offer=supplyOffer(state,now,division);
 if(!offer.available||revision!==offer.revision)throw conflict('Supply reward is not ready.');
 state.supply.lastClaimAt=now;state.supply.revision++;state.gold+=offer.gold;
 return {type:'supply',gold:offer.gold,nextAt:now+SUPPLY_INTERVAL_MS};
}
