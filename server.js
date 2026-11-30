// Web server and sync storage for hosts such as Railway. No packages needed.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/* Sync: one saved copy of your data, protected by the SYNC_KEY passcode.
   On Railway it must live on a volume, otherwise every redeploy would erase it. */
const KEY = process.env.SYNC_KEY || '';
const onRailway = !!process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_ENVIRONMENT_NAME;
const DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || (onRailway ? '' : path.join(__dirname, 'data'));
const FILE = DIR && path.join(DIR, 'glowup.json');
const LIMIT = 4 * 1024 * 1024;
const hash = s => crypto.createHash('sha256').update(s).digest();

function read() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { rev: 0, data: null }; throw e; }  // never overwrite a file we cannot read
}
function write(saved) {
  fs.mkdirSync(DIR, { recursive: true });
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.bak');
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(saved));
  fs.renameSync(FILE + '.tmp', FILE);
}
function api(req, res) {
  const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (KEY.length < 12) return send(503, { error: 'Sync is off. Add a SYNC_KEY variable of at least 12 characters in Railway.' });
  if (!DIR) return send(503, { error: 'Sync needs storage. Attach a volume to this service in Railway.' });
  let given = ''; try { given = decodeURIComponent((req.headers.authorization || '').replace(/^Bearer /, '')); } catch (e) {}
  // Wrong passcodes are answered slowly to make guessing impractical.
  if (!crypto.timingSafeEqual(hash(given), hash(KEY))) return setTimeout(() => send(401, { error: 'That passcode is not right.' }), 1500);
  const fail = e => { console.error(e); send(500, { error: 'The server could not read or save your data.' }); };
  if (req.method === 'GET') { try { return send(200, read()); } catch (e) { return fail(e); } }
  if (req.method !== 'PUT') return send(405, { error: 'Not allowed.' });
  const chunks = []; let size = 0;
  req.on('data', c => { size += c.length; if (size <= LIMIT) chunks.push(c); });
  req.on('end', () => {
    if (size > LIMIT) return send(413, { error: 'Your data is too large to sync.' });
    let body; try { body = JSON.parse(Buffer.concat(chunks)); } catch (e) { return send(400, { error: 'Bad request.' }); }
    if (!body || body.data?.version !== 1 || !Array.isArray(body.data.logs)) return send(400, { error: 'Bad request.' });
    try {
      const saved = read();
      if (body.baseRev !== saved.rev) return send(409, saved);  // another device saved first
      write({ rev: saved.rev + 1, data: body.data }); send(200, { rev: saved.rev + 1 });
    } catch (e) { fail(e); }
  });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
// Only the app's own files are served.
const ALLOWED = /^(index\.html|yt\.html|styles\.css|sw\.js|manifest\.webmanifest|favicon\.(svg|ico)|icon-[\w-]+\.png|(js|fonts|brand)\/[\w-]+\.(js|ttf|png|svg))$/;

http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/api/state') return api(req, res);
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  const notFound = () => { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); };
  if (!ALLOWED.test(name)) return notFound();
  fs.readFile(path.join(__dirname, name), (err, data) => {
    if (err) return notFound();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)], 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    res.end(data);
  });
}).listen(process.env.PORT || 3000, '0.0.0.0', () => console.log(`GlowUp running on port ${process.env.PORT || 3000}`));
