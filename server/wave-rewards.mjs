import { ELO_MILESTONES } from '../src/manager-elo.mjs';
import { packKeyForStage } from './pack-balance.mjs';

export const UTC_DAY_MS = 86400000;
const conflict = message => Object.assign(new Error(message), {status:409});
const dayAt = now => Math.floor(now / UTC_DAY_MS);

export function initialiseWaveRewards(state, historicPeak=state.eloMilli) {
  state.claimableGold ??= 0;
  state.goldClaimRevision ??= 0;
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

export function dailyLoginOffer(state, now) {
  const day = dayAt(now);
  const claimed = state.dailyLogin.lastDay !== null && state.dailyLogin.lastDay >= day;
  const packs = (state.dailyLogin.claims + Number(!claimed)) % 7 === 0 ? 1 : 0;
  return {day,claimed,gold:packs ? 0 : 150,packs};
}

export function claimDailyLogin(state, now, day, division) {
  const offer = dailyLoginOffer(state, now);
  if (day !== offer.day) throw conflict('Daily reward changed. Refresh to claim.');
  if (offer.claimed) throw conflict('Today’s reward is already claimed.');
  state.dailyLogin = {lastDay:offer.day,claims:state.dailyLogin.claims + 1};
  state.gold += offer.gold;
  state.freePacks += offer.packs;
  if (offer.packs) state.freePackTypes.push(packKeyForStage(division));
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
