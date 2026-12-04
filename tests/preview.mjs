import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { createHandler } from '../server/account.mjs';
import { createCareerHandler } from '../server/career-handler.mjs';
import { RULES } from '../server/career.mjs';
import { MemoryStore, MemoryCareerStore } from './store.mjs';

const root = path.resolve('dist');
const ip = '127.0.0.1';
const db = new MemoryCareerStore();
const account = createHandler({
  store: new MemoryStore(),
  ownerClaimHash: createHash('sha256').update('local-preview-owner').digest('hex'),
  rateSecret: 'local-preview-rate'
});
const catalogue = JSON.parse(gunzipSync(await readFile('src/vendor/match-sim/catalogue/catalogue.json.gz')));
let offset = 0;
const career = createCareerHandler({
  store: db, catalogue, clock: () => Date.now()+offset,
  async authenticate(req) {
    const res = await account(new Request(new URL('/api/club', req.url), {
      method: 'POST',
      headers: { 'Content-Type':'application/json', Origin:new URL(req.url).origin, Cookie:req.headers.get('cookie')||'' },
      body: '{"action":"session"}'
    }), { ip });
    return (await res.json()).account;
  }
});
const mime = {
  '.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json',
  '.woff2':'font/woff2','.txt':'text/plain','.json':'application/json'
};
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://'+req.headers.host);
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
}).listen(Number(process.env.BITBALLERZ_TEST_PORT??18773), ip, function () {
  console.log('Preview ready on '+this.address().port);
});
