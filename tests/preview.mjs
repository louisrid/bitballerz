import http from 'node:http';
import https from 'node:https';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { createHandler,readCareerIdentity } from '../server/account.mjs';
import { createCareerHandler } from '../server/career-handler.mjs';
import { RULES } from '../server/career.mjs';
import { MemoryStore, MemoryCareerStore } from './store.mjs';

const root = path.resolve('dist');
const ip = '127.0.0.1';
const db = new MemoryCareerStore();
const accounts = new MemoryStore();
const account = createHandler({
  store: accounts,
  ownerClaimHash: createHash('sha256').update('local-preview-owner').digest('hex'),
  rateSecret: 'local-preview-rate'
});
const catalogue = JSON.parse(gunzipSync(await readFile('src/vendor/match-sim/catalogue/catalogue.json.gz')));
let offset = 0;
const career = createCareerHandler({
  store: db, catalogue, clock: () => Date.now()+offset,
  authenticate:(request,context,options)=>readCareerIdentity(accounts,request,options)
});
const mime = {
  '.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json',
  '.ttf':'font/ttf','.woff2':'font/woff2','.txt':'text/plain','.json':'application/json'
};
const certPath = process.env.BITBALLERZ_TEST_TLS_CERT;
const keyPath = process.env.BITBALLERZ_TEST_TLS_KEY;
const tls = certPath && keyPath ? {cert:await readFile(certPath),key:await readFile(keyPath)} : null;
const origin = tls ? 'https://' : 'http://';

async function respond(req, res) {
  try {
    const url = new URL(req.url, origin+req.headers.host);
    const handler = url.pathname==='/api/club' ? account : url.pathname==='/api/career' ? career : null;
    if (handler) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await handler(new Request(url, {
        method:req.method, headers:req.headers, body:req.method==='POST' ? Buffer.concat(chunks) : undefined
      }), { ip });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    if (url.pathname === '/test/advance' && req.method === 'POST') {
      offset += 2 * RULES.slotMs;
      res.writeHead(204).end();
      return;
    }
    if (url.pathname === '/test/objective-layout' && req.method === 'POST') {
      const identity=await readCareerIdentity(accounts,new Request(url,{headers:req.headers}));
      if (!identity) return res.writeHead(401).end();
      await db.transact(identity.account.id,()=>{throw Error('Create the career first.');},state=>{
        if (!state.objectiveSlots) throw Error('Compact objective slots not initialized.');
        state.stats.won=state.objectiveSlots.wins.base+state.objectiveSlots.wins.target;
        state.stats.played=Math.max(state.stats.played,state.stats.won+state.stats.drawn+state.stats.lost);
        state.stats.goalsFor=state.objectiveSlots.goals.base+state.objectiveSlots.goals.target;
      });
      res.writeHead(204).end();
      return;
    }
    if (url.pathname === '/test/fund-store' && req.method === 'POST') {
      const identity=await readCareerIdentity(accounts,new Request(url,{headers:req.headers}));
      if (!identity) return res.writeHead(401).end();
      await db.transact(identity.account.id,()=>{throw Error('Create the career first.');},state=>{state.gold=100000;});
      res.writeHead(204).end();
      return;
    }
    const file = path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if (!file.startsWith(root+'/')) {
      res.writeHead(403).end();
      return;
    }
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(data);
  } catch (error) {
    console.error(error.message);
    res.writeHead(404).end('Missing page');
  }
}

const server = tls ? https.createServer(tls, respond) : http.createServer(respond);
server.listen(Number(process.env.BITBALLERZ_TEST_PORT??18773), ip, function () {
  console.log('Preview ready on '+this.address().port);
});
