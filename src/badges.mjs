/* Original BitBallerz crest artwork. All SVG geometry is authored for this game. */
export const SHAPES = [
 ['Classic','M60 6L108 21V64Q106 94 60 114Q14 94 12 64V21Z',42,51,1],
 ['Heritage','M12 12H108V61Q108 96 60 114Q12 96 12 61Z',45,51,1],
 ['Round','M60 7A53 53 0 1 1 60 113A53 53 0 1 1 60 7Z',44,60,1],
 ['Oval','M60 6C88 6 108 30 108 60S88 114 60 114S12 90 12 60S32 6 60 6Z',40,60,1],
 ['Diamond','M60 6L114 60L60 114L6 60Z',35,60,1],
 ['Hexagon','M34 8H86L113 36V84L86 112H34L7 84V36Z',45,60,1],
 ['Pennant','M16 9H104V69L60 113L16 69Z',39,49,1],
 ['Crown crest','M10 21L31 9L60 17L89 9L110 21V62Q108 93 60 114Q12 93 10 62Z',42,53,1]
];
// Silhouettes are drawn at 64 x 64, with cutouts constructed using even-odd fills.
// Each symbol has an individual optical scale and offset.
export const SYMBOLS = [
 ['Lion','M10 12L20 7L25 13L32 7L39 13L44 7L54 12L59 27L54 45L44 54L32 60L20 54L10 45L5 27ZM18 22L21 31L28 29L25 24ZM46 22L39 24L36 29L43 31ZM25 39L32 45L39 39L32 34ZM24 46L32 52L40 46L32 48Z',.94,0,-1],
 ['Eagle','M3 11L18 17L28 25L28 12L35 7L44 14L38 19L35 29L46 17L61 11L57 28L45 42L36 46L32 59L28 46L19 42L7 28ZM12 22L20 35L29 39L21 29ZM52 22L43 29L35 39L44 35Z',.97,0,0],
 ['Wolf','M6 7L24 16L32 12L40 16L58 7L55 31L47 47L32 59L17 47L9 31ZM16 24L20 32L28 34L25 27ZM48 24L39 27L36 34L44 32ZM25 43L32 49L39 43L32 39Z',.95,0,0],
 ['Bear','M7 12Q13 4 22 11Q32 7 42 11Q51 4 57 12L58 24Q61 35 55 45Q48 57 32 59Q16 57 9 45Q3 35 6 24ZM17 24A4 4 0 1 0 25 24A4 4 0 1 0 17 24ZM39 24A4 4 0 1 0 47 24A4 4 0 1 0 39 24ZM19 41Q32 29 45 41Q41 52 32 52Q23 52 19 41ZM27 40L37 40L32 45Z',.94,0,0],
 ['Fox','M5 8L25 20L32 17L39 20L59 8L55 35L43 49L32 59L21 49L9 35ZM15 26L28 32L25 39L18 35ZM49 26L46 35L39 39L36 32ZM27 47H37L32 53Z',.95,0,-1],
 ['Stag','M7 4H12L14 14L21 19L20 7H25L27 24L32 29L37 24L39 7H44L43 19L50 14L52 4H57L56 17L45 27L43 35L50 30L49 42L38 48L35 60H29L26 48L15 42L14 30L21 35L19 27L8 17ZM23 37L27 42L28 37ZM41 37H36L37 42Z',.98,0,0],
 ['Bull','M3 9L14 16L21 18L23 27L29 24H35L41 27L43 18L50 16L61 9L59 24L49 34L47 48L39 58H25L17 48L15 34L5 24ZM20 36L27 40L26 34ZM44 36L38 34L37 40ZM24 47A3 3 0 1 0 30 47A3 3 0 1 0 24 47ZM34 47A3 3 0 1 0 40 47A3 3 0 1 0 34 47Z',.98,0,-1],
 ['Ram','M32 13Q19 4 9 14Q0 24 7 38Q15 49 24 39L21 34Q15 40 12 32Q8 21 18 19Q22 18 25 24L23 42L32 58L41 42L39 24Q42 18 46 19Q56 21 52 32Q49 40 43 34L40 39Q49 49 57 38Q64 24 55 14Q45 4 32 13ZM26 32L30 38L30 31ZM38 32L34 31L34 38ZM28 46H36L32 51Z',.98,0,0],
 ['Tiger','M8 12L18 7L27 14L32 9L37 14L46 7L56 12L59 27L52 48L32 59L12 48L5 27ZM15 17L27 22L21 13ZM49 17L43 13L37 22ZM27 16L32 24L37 16L32 14ZM15 28L21 35L28 32L23 27ZM49 28L41 27L36 32L43 35ZM13 40L24 43L19 36ZM51 40L45 36L40 43ZM24 46L32 53L40 46L32 39Z',.95,0,0],
 ['Owl','M7 10L24 16Q32 10 40 16L57 10L54 35Q54 52 32 59Q10 52 10 35ZM14 29A10 10 0 1 0 34 29A10 10 0 1 0 14 29ZM36 29A7 7 0 1 0 50 29A7 7 0 1 0 36 29ZM27 41L32 49L37 41Z',.92,0,0],
 ['Raven','M4 49L18 35L17 17L27 7L42 10L47 16L60 20L48 25L37 23L40 37L30 49L18 55ZM28 16A3 3 0 1 0 34 16A3 3 0 1 0 28 16ZM22 30L35 31L30 41L19 44Z',.92,1,0],
 ['Falcon','M4 7L20 13L29 27L33 12L44 7L54 14L60 21L47 22L37 34L57 31L45 47L32 58L19 47L7 31L26 34ZM40 15L45 15L42 19Z',.93,0,-1],
 ['Shark','M3 36L15 27L26 25L35 7L40 25L53 28L61 36L54 43L42 46L29 43L19 48L15 41L3 48ZM45 33A3 3 0 1 0 51 33A3 3 0 1 0 45 33ZM43 39L55 39L50 43Z',.99,0,1],
 ['Dolphin','M6 40Q17 18 34 19L42 8L46 22L59 29L54 34L44 31Q37 46 23 47L16 57L13 48L5 51L10 43ZM43 25A2.5 2.5 0 1 0 48 25A2.5 2.5 0 1 0 43 25Z',.98,0,1],
 ['Horse','M9 54L15 31L29 15L27 6L37 10L43 5L44 17L57 34L51 43L40 40L34 56ZM34 25L39 30L44 27L40 23ZM18 42L28 30L24 46Z',.94,0,0],
 ['Serpent','M18 8Q40 0 50 15Q59 29 42 38L24 44Q20 48 25 51H49L44 59H22Q7 59 8 45Q8 35 21 31L38 25Q44 23 40 18Q35 12 23 19L15 22L6 15ZM35 12A3 3 0 1 0 41 12A3 3 0 1 0 35 12Z',.95,0,0],
 ['Boar','M8 20L7 8L23 15L32 9L41 15L57 8L56 20L58 35L49 50L39 58H25L15 50L6 35ZM15 32L24 36L23 29ZM49 32L41 29L40 36ZM19 43L26 49L25 41ZM45 43L39 41L38 49ZM28 46A3 3 0 1 0 34 46A3 3 0 1 0 28 46ZM36 46A3 3 0 1 0 42 46A3 3 0 1 0 36 46Z',.94,0,0],
 ['Panther','M7 12L19 7L27 15L32 13L37 15L45 7L57 12L59 32L49 49L32 59L15 49L5 32ZM14 25L25 29L28 36L19 33ZM50 25L45 33L36 36L39 29ZM25 43H39L32 51Z',.94,0,0],
 ['Crown','M5 15L19 27L32 7L45 27L59 15L53 45H11ZM12 50H52V58H12Z',.91,0,1],
 ['Fortress','M8 8H17V19H24V8H40V19H47V8H56V29L50 35V58H39V44Q32 33 25 44V58H14V35L8 29ZM27 22V29H37V22Z',.9,0,0],
 ['Crossed swords','M8 5L17 8L34 31L42 23L48 29L40 37L53 50L59 48L61 56L56 61L48 59L50 53L37 40L29 48L23 42L31 34L8 17ZM56 5L56 17L42 31L36 23L47 8ZM8 56L8 48L20 36L26 42L15 54L16 59L8 61L3 56L5 48Z',.91,0,0],
 ['Fleur','M32 3Q45 15 38 30Q53 17 60 29Q62 42 47 45L39 39V45H47V51H38L32 61L26 51H17V45H25V39L17 45Q2 42 4 29Q11 17 26 30Q19 15 32 3Z',.93,0,0],
 ['Trident','M32 3L42 17H36V45H49V24L45 25L53 10L61 25L57 24V48L48 56H36V61H28V56H16L7 48V24L3 25L11 10L19 25L15 24V45H28V17H22Z',.93,0,0],
 ['Anchor','M32 4A9 9 0 1 1 36 21V27H45V34H36V49Q48 47 51 38L45 39L53 28L61 40L56 39Q53 56 32 61Q11 56 8 39L3 40L11 28L19 39L13 38Q16 47 28 49V34H19V27H28V21A9 9 0 0 1 32 4ZM32 10A3 3 0 1 0 32 16A3 3 0 1 0 32 10Z',.94,0,0]
];
export const PALETTES = [
 ["Neon red","#FF204B","#FF668E"],
 ["Electric blue","#2458FF","#00BDFF"],
 ["Midnight blue","#1918B5","#6630F5"],
 ["Laser green","#05EE55","#00BE78"],
 ["Ultraviolet","#793CFF","#DA52FF"],
 ["Cherry","#F00057","#FF4786"],
 ["Black & blue","#131B28","#465DE0"],
 ["Sky blue","#00BCFF","#3378FF"],
 ["Aqua","#00E4C3","#008FBE"],
 ["Red & blue","#FF2050","#325AFF"],
 ["Hot pink","#FF13B5","#FF6CE9"],
 ["Ice blue","#5CEEFF","#159BFF"],
 ["Indigo","#2927DE","#7737FF"],
 ["Emerald","#00B76B","#16F3A8"],
 ["Periwinkle","#5269FA","#94B7FF"],
 ["Coral","#FF405B","#FF8059"],
 ["Electric plum","#A500E8","#FA43F6"],
 ["Mint","#36FFCA","#00B4A3"],
 ["Ocean","#1671FF","#00C8F7"],
 ["Graphite blue","#253447","#5367B8"]
];
export const PATTERNS=['Solid','Stripes','Hoops','Diagonal','Halved'];
// Thirty composed starting points. These are fixed, not random unreviewed combinations.
export const PRESETS = [
 [0,0,0,0],[1,1,2,2],[2,2,1,0],[7,3,4,4],[0,4,5,3],[5,5,3,0],[1,6,9,4],[2,7,6,2],[0,8,0,1],[3,9,12,0],
 [4,10,2,3],[6,11,7,0],[5,12,8,4],[3,13,11,0],[1,14,5,1],[7,15,13,2],[0,16,14,0],[2,17,15,4],[7,18,16,0],[1,19,19,3],
 [5,20,9,2],[0,21,10,0],[6,22,18,1],[2,23,17,0],[4,1,12,0],[3,5,8,3],[7,0,6,4],[1,2,13,1],[5,9,4,2],[0,14,1,3]
].map(([shape,symbol,palette,pattern])=>Object.freeze({shape,symbol,palette,pattern}));
export function validBadge(b){return !!b&&['shape','symbol','palette','pattern'].every((k,i)=>Number.isInteger(b[k])&&b[k]>=0&&b[k]<[SHAPES.length,SYMBOLS.length,PALETTES.length,PATTERNS.length][i])}
export function randomBadge(){return {...PRESETS[Math.floor(Math.random()*PRESETS.length)]}}
export function luminance(hex){const c=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]}
export function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
export function kitColours(b){const [,a,d]=PALETTES[validBadge(b)?b.palette:0];const white='#F7F8FC',black='#20252B';const away=contrast(a,white)>3.2?white:black;const options=['#FF13B5','#00E7C2','#7737FF','#159BFF','#FF204B','#F7F8FC','#20252B'];const keeper=options.sort((x,y)=>Math.min(contrast(y,a),contrast(y,away))-Math.min(contrast(x,a),contrast(x,away)))[0];return {home:{shirt:a,trim:d,shorts:black,socks:white},away:{shirt:away,trim:a,shorts:black,socks:white},keeper:{shirt:keeper,trim:contrast(keeper,white)>3?white:black,shorts:black,socks:white}}}
/* All 192 pairs fitted to the outer crest with a 4.8-unit safety inset. */
const FIT=[[1.178,1.129,1.053,1.162,1.043,0.945,1.02,1.153,1.178,1.201,1.183,1.026,1.064,1.081,1.126,1.144,1.106,1.204,1.219,1.166,0.998,1.208,1.178,1.141],[1.096,1.053,1.126,1.164,1.126,0.979,1.042,1.076,1.126,1.259,1.084,1.107,0.977,1.006,1.056,1.053,1.183,1.137,1.098,1.157,0.969,0.998,0.998,0.987],[1.233,1.034,1.06,1.191,1.039,0.997,0.981,1.205,1.199,1.178,1.162,1.023,1.068,1.09,1.163,1.134,1.113,1.191,1.147,1.143,1.006,1.254,1.21,1.194],[1.259,1.06,1.11,1.233,1.086,1.053,1.015,1.203,1.254,1.226,1.18,1.069,1.082,1.121,1.252,1.184,1.165,1.233,1.201,1.22,1.062,1.259,1.219,1.214],[1.144,0.958,0.96,1.068,0.942,0.896,0.896,1.148,1.086,1.073,1.06,0.928,1.018,1.007,1.068,1.003,1.008,1.094,1.023,1.013,0.888,1.259,1.068,1.179],[1.218,1.071,1.078,1.191,1.058,1.006,1.006,1.2,1.194,1.188,1.227,1.042,1.138,1.126,1.191,1.165,1.132,1.191,1.187,1.175,1.026,1.2,1.2,1.187],[1.22,1.104,1.251,1.219,1.207,1.158,1.092,1.127,1.207,1.259,1.143,1.191,1.052,1.058,1.076,1.076,1.259,1.22,1.124,1.188,1.004,1.181,1.122,1.139],[1.085,1.117,1.17,1.219,1.154,1.071,1.115,1.206,1.207,1.259,1.131,1.136,1.024,1.073,1.102,1.043,1.22,1.259,1.11,1.159,1.049,0.988,0.988,0.993]];
const OFFSET_Y=[[5,5,5,5,5,5,5,3,5,5,0,5,-3,-2,4,3,5,5,-2,5,3,5,4,5],[5,4,5,5,5,5,2,2,5,4,3,5,0,0,5,5,5,5,1,3,1,5,5,5],[3,5,5,5,5,5,5,4,4,5,-1,5,-5,-5,-2,-1,5,5,-2,2,-1,0,1,0],[1,5,5,5,5,5,5,5,5,5,0,5,-5,-5,-4,1,5,5,-1,3,-2,0,3,-5],[5,5,5,4,5,5,5,5,4,5,-2,5,-5,-5,-4,-1,5,5,-2,2,-1,0,1,0],[2,5,5,3,5,5,5,0,2,4,-2,5,-5,-5,-3,-1,5,3,-3,3,-1,0,0,0],[3,0,3,1,2,5,0,0,2,0,-1,2,-3,-4,0,0,1,2,-4,-2,-4,5,3,4],[5,5,5,5,5,5,5,3,5,3,4,5,2,-1,4,5,5,4,2,4,-2,5,5,5]];
let serial=0;
export function renderBadge(b, size=96){b=validBadge(b)?b:PRESETS[0];const [,shape,safe,cy]=SHAPES[b.shape];const [,symbol,opt,dx,dy]=SYMBOLS[b.symbol];const [,base,second]=PALETTES[b.palette];const id='crest-'+(++serial);const bg=[base,second];const mixed=b.pattern!==0;const light='#FFFFFF',dark='#111820';const score=x=>mixed?Math.min(...bg.map(c=>contrast(x,c))):contrast(x,base);const ink=score(light)>=score(dark)?light:dark;// Dark silhouettes do not need a white halo on the brighter palettes.
 const edge=ink===light?dark:ink;
 const patterns=['',`<path d="M24 0H48V120H24ZM72 0H96V120H72Z" fill="${second}"/>`,`<path d="M0 25H120V45H0ZM0 75H120V95H0Z" fill="${second}"/>`,`<path d="M-38 120L82 0H120V38L38 120Z" fill="${second}"/>`,`<path d="M60 0H120V120H60Z" fill="${second}"/>`];
 const s=safe*2/64*opt*FIT[b.shape][b.symbol];const x=60-32*s+dx*s,y=cy-32*s+dy*s+OFFSET_Y[b.shape][b.symbol];const outer='#080C12';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="Club badge"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="120" height="120" fill="${base}"/>${patterns[b.pattern]}</g><path d="${shape}" fill="none" stroke="${outer}" stroke-width="4.2" stroke-linejoin="round"/><g transform="translate(${x} ${y}) scale(${s})"><path d="${symbol}" fill="${ink}" fill-rule="evenodd" stroke="${edge}" stroke-width="${ink===light?2.4:0}" stroke-linejoin="round" paint-order="stroke fill"/></g></svg>`}
export function renderKit(k, size=84){return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 96 100" aria-label="Football kit" role="img"><g stroke="#111820" stroke-width="3" stroke-linejoin="round"><path fill="${k.shirt}" d="M29 6L38 3L48 13L58 3L67 6L88 22L76 43L67 36V60H29V36L20 43L8 22Z"/><path fill="${k.trim}" d="M38 3L48 13L58 3L61 8L48 20L35 8Z"/><path fill="${k.trim}" d="M12 18L24 32L20 43L8 22ZM84 18L72 32L76 43L88 22Z"/><path fill="${k.shorts}" d="M28 64H68L72 84H50L48 74L46 84H24Z"/><path fill="${k.socks}" d="M28 88H43V97H28ZM53 88H68V97H53Z"/></g></svg>`}

// A single home colour and a fixed white opponent in career matches.
export function careerPaint(b){const [,colour,ink]=PALETTES[validBadge(b)?b.palette:0];return [{colour,ink,outline:'#181818'},{colour:'#ffffff',ink:'#20252B',outline:'#181818'}];}
