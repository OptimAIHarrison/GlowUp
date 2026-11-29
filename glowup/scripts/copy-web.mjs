// Gathers the web app into www/ for the phone builds.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of ['index.html','styles.css','yt.html','manifest.webmanifest','sw.js','favicon.svg','favicon.ico','icon-maskable-512.png','icon-180.png','icon-192.png','icon-512.png','js','fonts'])
  cpSync(f, `www/${f}`, { recursive: true });
