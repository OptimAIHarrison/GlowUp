// Small web server for hosts such as Railway. No packages needed.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
// Only the app's own files are served.
const ALLOWED = /^(index\.html|yt\.html|styles\.css|sw\.js|manifest\.webmanifest|favicon\.(svg|ico)|icon-[\w-]+\.png|(js|fonts|brand)\/[\w-]+\.(js|ttf|png|svg))$/;

http.createServer((req, res) => {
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
