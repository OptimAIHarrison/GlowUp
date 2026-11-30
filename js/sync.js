/* Keeps devices in step through the server in server.js.
   Each sync does a three-way merge: what changed here, and what changed there, since the last sync. */
const LOCAL_SETTINGS = ['theme', 'voiceName', 'voiceRate', 'reminders'];

/* Same content gives the same text, whatever order the keys are in. */
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);
const same = (a, b) => canon(a) === canon(b);
const isMap = v => v && typeof v === 'object' && !Array.isArray(v);
const isList = v => Array.isArray(v) && v.every(x => isMap(x) && x.id);

function merge(base, mine, theirs) {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (isList(mine) && isList(theirs)) {
    const by = list => new Map((list || []).map(x => [x.id, x]));
    const b = by(base), m = by(mine), t = by(theirs);
    return [...new Set([...t.keys(), ...m.keys()])].map(id => merge(b.get(id), m.get(id), t.get(id))).filter(x => x !== undefined);
  }
  if (isMap(mine) && isMap(theirs)) {
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge(base?.[k], mine[k], theirs[k]); if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return mine;  // both changed the same thing: the device in your hand wins
}

function mergeState(base, mine, theirs) {
  const out = merge(base, mine, theirs);
  // A day this device only locked in automatically follows the other device's changes.
  const planFor = (state, date) => {
    const prog = state.programmes.map(g => g.sessions?.[date]).filter(Boolean);
    return [...(state.template[weekday(date)] || []).filter(x => !(prog.length && x.type === 'calisthenics')), ...prog];
  };
  const set = list => list.map(canon).sort().join();
  for (const date in mine.days) {
    if (base.days[date] || set(mine.days[date]) !== set(planFor(base, date))) continue;
    out.days[date] = theirs.days[date] || planFor(out, date);
  }
  out.startDate = [mine.startDate, theirs.startDate].sort()[0];
  // The same session logged on both devices counts once.
  const seen = new Set();
  out.logs = [...out.logs].reverse().filter(l => { const k = l.sessionId ? l.date + l.sessionId : l.id; return seen.has(k) ? false : seen.add(k); }).reverse();
  return out;
}

const Sync = {
  KEY: 'glowup.sync', meta: null, status: '', busy: false, again: false, timer: null,
  load() { try { this.meta = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { this.meta = null; } },
  keep() { try { localStorage.setItem(this.KEY, JSON.stringify(this.meta)); } catch (e) { this.status = 'This browser cannot save the sync details.'; } },
  off() { clearTimeout(this.timer); this.meta = null; this.status = ''; try { localStorage.removeItem(this.KEY); } catch (e) {} },
  /* The part of the data that travels between devices. */
  shared(s = Store.s) { const c = JSON.parse(JSON.stringify(s)); LOCAL_SETTINGS.forEach(k => delete c.settings[k]); return c; },
  clean(data) { return this.shared(cleanState(JSON.parse(JSON.stringify(data)))); },
  async call(key, method = 'GET', body) {
    let r;
    try { r = await fetch('api/state', { method, cache: 'no-store', headers: { Authorization: `Bearer ${encodeURIComponent(key)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); }
    catch (e) { throw new Error('No connection. Changes are saved here and will sync later.'); }
    let json = null; try { json = await r.json(); } catch (e) {}
    if (!json || (!r.ok && r.status !== 409)) throw new Error(json?.error || 'This web address has no sync server.');
    return { ...json, conflict: r.status === 409 };
  },
  /* Put synced data on this device without losing its own preferences. */
  apply(data) {
    const mine = Store.s.settings, local = Object.fromEntries(LOCAL_SETTINGS.map(k => [k, mine[k]]));
    Store.s = { ...data, settings: { ...data.settings, ...local } };
    Store.freeze(); this.applying = true; Store.save(); this.applying = false;
  },
  /* True while someone is mid-task, so the screen is not changed under them. */
  inUse() { return document.getElementById('dialog').open || !document.getElementById('player').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName); },
  async run() {
    if (!this.meta) return;
    if (this.busy) { this.again = true; return; }
    if (this.inUse()) return this.soon(5000);
    this.busy = true;
    const meta = this.meta;
    try {
      let remote = await this.call(meta.key), done = false;
      for (let tries = 0; tries < 4 && !done; tries++) {
        if (this.meta !== meta) return;  // sync was turned off meanwhile
        if (!remote.rev) throw new Error('The synced copy is missing. Turn sync off and on again to upload this device.');
        if (this.inUse()) { this.again = true; return; }
        const theirs = this.clean(remote.data), mine = this.shared();
        const merged = this.clean(mergeState(meta.base, mine, theirs));
        const changedHere = !same(merged, mine);
        if (changedHere) this.apply(merged);
        if (same(merged, theirs)) { meta.base = theirs; done = true; }
        else {
          const sent = await this.call(meta.key, 'PUT', { baseRev: remote.rev, data: merged });
          if (sent.conflict) { meta.base = theirs; remote = sent; } else { meta.base = merged; done = true; }
        }
        if (this.meta === meta) this.keep();
        if (changedHere) render();
      }
      if (done) this.setStatus(`Synced at ${fmtTime(toTime(new Date().getHours()*60 + new Date().getMinutes()))}`);
    } catch (e) { this.setStatus(e.message); }
    finally { this.busy = false; if (this.again) { this.again = false; this.soon(3000); } }
  },
  soon(ms = 1500) { clearTimeout(this.timer); if (this.meta) this.timer = setTimeout(() => this.run(), ms); },
  setStatus(text) { this.status = text; const el = document.getElementById('syncStatus'); if (el) el.textContent = text; },
  async connect(key) {
    try {
      this.setStatus('Connecting…');
      const remote = await this.call(key);
      if (!remote.rev) {
        const data = this.shared(), sent = await this.call(key, 'PUT', { baseRev: 0, data });
        if (sent.conflict) return this.connect(key);
        return this.start(key, data);
      }
      const theirs = this.clean(remote.data);
      this.setStatus('');
      const dlg = document.getElementById('dialog');
      dlg.innerHTML = `<h2>There is already a synced copy</h2><p>It has ${theirs.logs.length} logged ${theirs.logs.length === 1 ? 'activity' : 'activities'}. This device has ${Store.s.logs.length}. Which should both use?</p>
        <button class="primary wide" data-pick="theirs">Use the synced copy</button><p class="muted">Replaces the data on this device.</p>
        <button class="wide" data-pick="mine">Use this device's data</button><p class="muted">Replaces the synced copy.</p><button class="ghost wide" data-pick="">Cancel</button>`;
      dlg.querySelectorAll('[data-pick]').forEach(b => b.onclick = async () => {
        const pick = b.dataset.pick; dlg.close(); if (!pick) return;
        try {
          // Keep the copy that is about to be replaced, just in case.
          localStorage.setItem('glowup.before-sync', JSON.stringify(pick === 'theirs' ? Store.s : theirs));
          if (pick === 'theirs') { this.apply(theirs); this.start(key, theirs); }
          else { const data = this.shared(), sent = await this.call(key, 'PUT', { baseRev: remote.rev, data }); if (sent.conflict) return this.connect(key); this.start(key, data); }
        } catch (e) { toast(e.message); }
      });
      dlg.showModal();
    } catch (e) { this.setStatus(e.message); toast(e.message); }
  },
  start(key, base) { this.meta = { key, base }; this.keep(); this.status = 'Synced just now'; render(); toast('Sync is on.'); },
  panel() {
    if (!location.protocol.startsWith('http') || Native.on) return '';
    return this.meta
      ? `<div class="panel"><h2>Sync</h2><p id="syncStatus" role="status">${esc(this.status || 'Sync is on')}</p><div class="row actions"><button class="primary" data-sync="now">Sync now</button><button class="ghost" data-sync="off">Turn off on this device</button></div></div>`
      : `<form class="panel" data-sync-form><h2>Sync</h2><p class="muted">Share your data between your phone and computer. Enter the passcode you set on your server.</p><label>Sync passcode<input type="password" name="key" required minlength="12" autocomplete="current-password"></label><p id="syncStatus" class="error" role="status">${esc(this.status)}</p><button class="primary">Turn on sync</button></form>`;
  }
};

Sync.load();
const savedHook = Store.onSave;
Store.onSave = () => { savedHook?.(); if (!Sync.applying && Sync.meta && !same(Sync.shared(), Sync.meta.base)) Sync.soon(); };
document.addEventListener('click', e => {
  const a = e.target.closest('[data-sync]')?.dataset.sync;
  if (a === 'now') { e.target.blur(); Sync.run(); }
  if (a === 'off') { Sync.off(); render(); }
});
document.addEventListener('submit', e => {
  if (!e.target.matches('[data-sync-form]')) return;
  e.preventDefault(); const key = new FormData(e.target).get('key').trim(); document.activeElement?.blur(); Sync.connect(key);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.soon(200); });
window.addEventListener('online', () => Sync.soon(200));
setInterval(() => { if (document.visibilityState === 'visible') Sync.run(); }, 30000);
if (ui.tab === 'settings') render();
Sync.soon(300);
