// Serves the game files and the shared multiplayer API.
//   node tools/serve.mjs            → http://localhost:5173
//   PORT=8080 HOST=0.0.0.0 node tools/serve.mjs   (HOST=0.0.0.0 lets a phone on your LAN connect)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MatchService, serveMatch } from './multiplayer.mjs';
import { FilePolicy, RedisPolicy, learningApi } from './learning.mjs';
import { MODEL_VERSION } from '../js/ai/network.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 5173;
const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// Only run the simulation timer while games are paired. The slower cleanup
// timer handles expired rooms and completed matches when the arena is idle.
let ticker;
const matches = new MatchService(Date.now, () => {
  if (ticker) return;
  ticker = setInterval(() => {
    if (matches.maintain()) return;
    clearInterval(ticker);
    ticker = null;
  }, 1000 / 30);
  ticker.unref();
});
setInterval(() => { if (!ticker) matches.maintain(); }, 1000).unref();
const redisUrl = process.env.UPSTASH_REDIS_REST_URL, redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!!redisUrl !== !!redisToken) throw Error('Configure both Upstash learning storage variables');
const policyStore = redisUrl ? new RedisPolicy(redisUrl,redisToken)
  : new FilePolicy(path.join(process.env.LEARNING_DATA_DIR || path.join(root,'.learning'),MODEL_VERSION+'.json'));
const serveLearning = learningApi(policyStore,process.env.PAGES_ORIGIN);
const server = http.createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/api/match') return await serveMatch(req, res, matches);
    if (pathname === '/api/learning') return await serveLearning(req,res);
    if (pathname.endsWith('/')) pathname += 'index.html';
    if (!/^\/(?:index\.html$|multiplayer-config\.js$|(?:assets|js|css)\/)/.test(pathname) || /(?:^|\/)\.|[\\:]/.test(pathname)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const file = path.resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' }).end('Forbidden');
      return;
    }
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=3600' : 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});

const launch = process.platform === 'win32' && process.argv.includes('--open');
server.once('error', err => {
  if (!launch || err.code !== 'EADDRINUSE') throw err;
  server.listen(0, host);
});
server.once('listening', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('Crown Clash → ' + url);
  if (!launch) return;
  const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url],
    { detached:true, stdio:'ignore', windowsHide:true });
  browser.on('error', () => console.warn('Open the URL above to play.'));
  browser.unref();
});
server.listen(port, host);
