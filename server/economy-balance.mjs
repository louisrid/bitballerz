// V94: one place to tune the economy. Historical fixtures keep their original
// earnings recipe, historical rewards keep their stored gold and pack types.
export const ECONOMY_V10_START_MS=Date.UTC(2026,11,6,0,57);
export const V10_MATCH_EARNINGS=Object.freeze([[65,35,18],[70,38,20],[75,40,22],[80,45,24],[95,55,35],[105,60,40],[120,70,45]].map(Object.freeze));
export const V10_GOAL_GOLD=8;
export const V10_GOAL_CAP=32;
// V199: one match-gem store for every new fixture (all divisions). Fixtures
// already created keep the store stored on them; banked gems are never trimmed.
export const V10_STORAGE=20000;
export const V10_NPC_EASE=Object.freeze({500000:7,650000:11,800000:8});
export const V10_OPPONENT_BOOST=Object.freeze([0,0,0,5,3,6,8]);
export const V10_PROMOTION_TARGETS=Object.freeze({
 3:Object.freeze({matches:20,points:33,quality:70}),
 4:Object.freeze({matches:30,points:34,quality:75}),
 5:Object.freeze({matches:40,points:36,quality:80})
});
export const V10_PROMOTION_GOLD=Object.freeze([0,250,350,500,750,1000,1500]);
export const V10_PROMOTION_PACKS=20;
export const V10_SHOP_PRICES=Object.freeze({base:[110,10,50],uncommon:[350,70,70],rare:[1150,200,77],super:[3600,600,83],diamond:[8500,1250,88]});
export const V10_PREMIUM=Object.freeze({name:'Premium Pack',price:1600,min:68,max:76,high:74,rareMax:82,odds:[250,1500,6000],secondaryRare:1000,strictRange:true});
// Paid squad builder becomes more useful as the club advances. Values are
// [price, minimum standard OVR, maximum standard OVR, featured standard OVR,
// maximum Rare OVR, cumulative Diamond/Super/Rare odds out of 10000].
const recipe=([price,min,max,high,rareMax,odds,exchangeGold])=>Object.freeze({price,min,max,high,rareMax,odds:Object.freeze(odds),strictRange:true,...(exchangeGold?{exchangeGold}:{})});
export const V10_SQUAD_RECIPES=Object.freeze([
 [450,55,65,62,77,[0,20,320]],
 [500,58,68,65,78,[0,40,540]],
 [550,62,72,68,79,[5,75,925]],
 [650,66,74,71,80,[10,110,1310]],
 [750,69,76,73,81,[15,165,1965]],
 [850,70,76,75,82,[20,220,2520]],
 [950,70,76,75,82,[25,275,3025]]
].map(recipe));
export const V10_REWARD_RECIPES=Object.freeze([
 [0,55,60,59,77,[0,0,50],120],
 [0,59,64,63,77,[0,0,100],150],
 [0,63,68,67,78,[0,20,350],180],
 [0,66,72,71,79,[0,50,900],220],
 [0,70,75,74,81,[15,120,1700],260],
 [0,72,76,75,82,[30,250,2900],300],
 [0,73,76,76,82,[60,450,4200],350]
].map(recipe));
export const V10_OBJECTIVE_LEVELS=Object.freeze({
 wins:[[10,250,1],[50,500,2],[150,1000,2],[500,1600,3],[1000,2000,4],[2000,2500,5],[4000,4000,6]],
 goals:[[25,150,1],[100,350,1],[300,600,2],[1000,1000,3],[2000,1400,3],[4000,2000,4],[8000,3000,5]],
 signings:[[20,150,1],[50,200,1],[100,350,1],[200,500,2],[350,700,2],[500,1000,3],[750,1500,4],[1000,2000,4],[1500,3000,5]]
});
