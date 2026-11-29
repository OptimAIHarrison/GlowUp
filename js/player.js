/* Full-screen workout and meditation players. Timers use the clock, so they stay accurate in the background. */
const Native = {
  on: !!window.Capacitor?.isNativePlatform?.(),
  plugin(name) { return this.on ? window.Capacitor.Plugins?.[name] : null; }
};
/* Voices the device offers, softest and most natural first. */
const Voice = {
  list: [],
  score(v) {
    let n = /^en/i.test(v.lang) ? 100 : 0;
    if (/natural|neural|premium|enhanced|siri/i.test(v.name + v.voiceURI)) n += 40;
    if (/karen|catherine|matilda|serena|martha|kate|samantha|moira|fiona|sonia|libby|natasha|uk english female/i.test(v.name)) n += 20;
    if (/en[-_]AU/i.test(v.lang)) n += 8; else if (/en[-_]GB/i.test(v.lang)) n += 5;
    if (/compact|eloquence|espeak|albert|zarvox|bells|boing|bubbles|jester|organ|trinoids|whisper|bahh|cellos|wobble|grandma|grandpa|rocko|reed|rishi|fred|ralph|junior|superstar/i.test(v.name + v.voiceURI)) n -= 60;
    return n;
  },
  async load() {
    try {
      const tts = Native.plugin('TextToSpeech');
      const raw = tts ? (await tts.getSupportedVoices()).voices : window.speechSynthesis?.getVoices() || [];
      this.list = raw.map((v, index) => ({ v, index, name: v.name, lang: v.lang, voiceURI: v.voiceURI || v.name }))
        .filter(x => /^en/i.test(x.lang)).sort((a,b) => this.score(b) - this.score(a));
    } catch (e) { this.list = []; }
  },
  chosen() { return this.list.find(x => x.voiceURI === Store.s.settings.voiceName) || this.list[0]; }
};
Voice.load();
window.speechSynthesis?.addEventListener?.('voiceschanged', () => Voice.load().then(() => typeof ui !== 'undefined' && ui.tab === 'settings' && render()));

const Sound = {
  ctx: null,
  unlock() { try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); } catch (e) {} },
  /* Soft chime: gentle fade in, long fade out. */
  tone(freq, dur = .5, vol = .14) {
    if (!Store.s.settings.sound || !this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
    o.frequency.value = freq; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .04); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  },
  bell() { this.tone(432, 3.5, .2); this.tone(648, 2.8, .07); },
  say(text, force) {
    if (!force && !Store.s.settings.voice) return;
    const v = Voice.chosen(), rate = Store.s.settings.voiceRate || .86;
    const tts = Native.plugin('TextToSpeech');
    if (tts) { tts.speak({ text, lang: v?.lang || 'en-AU', rate, pitch: 1, volume: .8, category: 'playback', ...(v ? { voice: v.index } : {}) }).catch(() => {}); return; }
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v.v; u.lang = v.lang; } u.rate = rate; u.pitch = 1; u.volume = .8; speechSynthesis.speak(u);
  },
  hush() { window.speechSynthesis?.cancel(); Native.plugin('TextToSpeech')?.stop().catch(() => {}); }
};
let wake = null;
const keepAwake = async on => { try { if (on) wake = await navigator.wakeLock?.request('screen'); else { await wake?.release(); wake = null; } } catch (e) {} };
const clockText = s => `${Math.floor(s/60)}:${pad(s%60)}`;

const Player = {
  timer: null,
  el() { return document.getElementById('player'); },
  close() { clearInterval(this.timer); Sound.hush(); keepAwake(false); this.el().hidden = true; this.el().innerHTML = ''; document.body.classList.remove('locked'); },
  open(html) { this.el().innerHTML = html; this.el().hidden = false; document.body.classList.add('locked'); keepAwake(true); },

  workout(steps, meta) {
    Sound.unlock();
    let i = 0, resting = true, left = 5, paused = false, last = Date.now(), active = 0, done = new Set();
    const ex = s => EXERCISES.find(e => e.id === s.id);
    this.open(`<div class="player-inner"><header><button class="ghost" data-p="quit">${icon('close')} End</button><span id="pCount"></span></header>
      <div class="bar"><i id="pBar"></i></div><p id="pPhase" class="eyebrow"></p><h2 id="pName"></h2><div id="pFig"></div>
      <div class="big" id="pTime" aria-live="off"></div><p id="pTarget" class="target"></p><ol id="pSteps"></ol>
      <div class="controls"><button class="ghost" data-p="back">${icon('left')} Back</button><button data-p="pause" id="pPause">Pause</button><button class="primary" data-p="next" id="pNext"></button></div></div>`);
    const $ = id => document.getElementById(id);
    const show = () => {
      const s = steps[i], e = ex(s);
      $('pCount').textContent = `${i+1} of ${steps.length}`;
      $('pBar').style.width = `${i / steps.length * 100}%`;
      $('pPhase').textContent = resting ? `Get ready: ${s.phase}` : s.phase;
      $('pName').textContent = e.name;
      $('pFig').innerHTML = Figure.html(e.anim);
      $('pTarget').textContent = s.target ? `Aim for ${s.target}` : 'Keep going until the timer ends';
      $('pSteps').innerHTML = e.steps.map(x => `<li>${x}</li>`).join('');
      $('pNext').innerHTML = resting ? `${icon('play')} Start now` : `${icon('check')} Done`;
      this.el().classList.toggle('resting', resting);
      tickText();
    };
    const tickText = () => $('pTime').textContent = clockText(Math.max(0, Math.ceil(left)));
    const begin = () => { resting = false; left = steps[i].secs; Sound.tone(660, .8); navigator.vibrate?.(120); show(); };
    const rest = () => { resting = true; left = Math.max(5, steps[i-1].rest); navigator.vibrate?.(60); Sound.say(`Lovely. Take a breath. Next is ${ex(steps[i]).name}.`); show(); };
    const finish = complete => {
      clearInterval(this.timer); keepAwake(false);
      const mins = Math.round(active / 60);
      if (complete) { Sound.bell(); Sound.say('All done. Beautiful work today.'); }
      if (!complete && (done.size === 0 || mins < 1)) { this.close(); return; }
      this.close();
      // Ticks off a planned session only if most exercises were done and real time was spent on them.
      const planned = steps.reduce((a,s) => a + s.secs, 0);
      const reps = {}; done.forEach(k => { const s = steps[k]; if (s.reps) reps[s.id] = (reps[s.id] || 0) + s.reps; });
      meta.onFinish({ reps, mins: Math.max(1, mins), done: done.size, total: steps.length, complete: done.size >= steps.length * .7 && active >= planned * .4 });
    };
    const advance = completed => {
      if (completed) done.add(i);
      if (i === steps.length - 1) return finish(true);
      i++; rest();
    };
    this.el().onclick = ev => {
      const a = ev.target.closest('[data-p]')?.dataset.p; if (!a) return;
      if (a === 'quit') { const was = paused; paused = true; if (confirm('End this workout? Anything completed can be logged.')) finish(false); else { paused = was; last = Date.now(); } }
      if (a === 'pause') { paused = !paused; last = Date.now(); $('pPause').textContent = paused ? 'Resume' : 'Pause'; }
      if (a === 'next') { if (resting) begin(); else advance(true); }
      if (a === 'back' && i > 0) { i--; done.delete(i); resting = true; left = 5; show(); }
    };
    show(); Sound.say(`Let's begin with ${ex(steps[0]).name}. Take your time.`);
    this.timer = setInterval(() => {
      const now = Date.now(), dt = (now - last) / 1000; last = now;
      if (paused) return;
      const before = Math.ceil(left); left -= dt;
      active += !resting && steps[i].hold ? dt : Math.min(dt, Math.max(0, left + dt));
      const after = Math.ceil(left);
      if (after !== before && after <= 3 && after > 0) Sound.tone(523, .4, .08);
      if (left <= 0 && !resting && steps[i].hold) {
        // Rep sets wait for you: the timer is a guide, Done moves on.
        $('pTime').textContent = '0:00'; $('pTarget').textContent = `Finish your ${steps[i].reps} reps, then tap Done`;
        if (before > 0) Sound.tone(660, 1);
      } else if (left <= 0) { if (resting) begin(); else advance(true); } else tickText();
    }, 200);
  },

  /* Plays a YouTube video inside the app. */
  video(id, title, onDone) {
    const iosApp = Native.on && window.Capacitor.getPlatform() === 'ios';
    const src = iosApp ? (HOSTED_URL ? `${HOSTED_URL.replace(/\/?$/, '/')}yt.html?v=${id}` : '') : `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`;
    this.open(`<div class="player-inner"><header><button class="ghost" data-p="quit">${icon('close')} Close</button></header><h2>${esc(title)}</h2>
      ${src ? `<div class="video"><iframe src="${src}" title="${esc(title)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : '<p class="muted">To play videos in the iPhone app, add your published web address in js/data.js.</p>'}
      <p class="muted">Video not playing? <a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Watch it on YouTube</a>.</p>
      <div class="controls"><button class="primary" data-p="done">${icon('check')} I did it</button></div></div>`);
    this.el().onclick = ev => {
      const a = ev.target.closest('[data-p]')?.dataset.p; if (!a) return;
      this.close(); if (a === 'done') onDone();
    };
  },

  /* opts: {mins, mode:'silent'|'guided', script, interval, breath} */
  meditate(o, onFinish) {
    Sound.unlock();
    const total = o.mins * 60; let elapsed = 0, last = Date.now(), paused = false, line = -1, bells = 0;
    const lines = o.mode === 'guided' ? SCRIPTS[o.script].lines : [];
    this.open(`<div class="player-inner med"><header><button class="ghost" data-p="quit">${icon('close')} End</button><span>${o.mode === 'guided' ? SCRIPTS[o.script].name : 'Silent sit'}</span></header>
      <div class="orb ${o.breath ? 'breathe' : ''}"><div class="big" id="mTime">${clockText(total)}</div></div>
      <p id="mLine" class="line" aria-live="polite">${o.breath ? 'Breathe in as the circle grows, out as it shrinks.' : 'Sit comfortably. A bell marks the start and end.'}</p>
      <div class="controls"><button data-p="pause" id="mPause">Pause</button></div></div>`);
    const $ = id => document.getElementById(id);
    const end = () => {
      clearInterval(this.timer); const mins = Math.round(elapsed / 60); this.close();
      if (mins >= 1) onFinish({ mins, complete: elapsed >= total * .9 });
    };
    this.el().onclick = ev => {
      const a = ev.target.closest('[data-p]')?.dataset.p;
      if (a === 'quit') end();
      if (a === 'pause') { paused = !paused; last = Date.now(); $('mPause').textContent = paused ? 'Resume' : 'Pause'; this.el().classList.toggle('paused', paused); if (paused) Sound.hush(); }
    };
    Sound.bell();
    const started = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now(), dt = (now - last) / 1000; last = now;
      if (paused) return;
      elapsed = Math.min(total, elapsed + dt);
      $('mTime').textContent = clockText(Math.ceil(total - elapsed));
      while (line + 1 < lines.length && elapsed >= lines[line+1][0] * total && now - started > 2500) {
        line++; $('mLine').textContent = lines[line][1]; Sound.say(lines[line][1]);
      }
      if (o.interval && elapsed < total - 5 && Math.floor(elapsed / (o.interval*60)) > bells) { bells++; Sound.tone(660, 2, .15); }
      if (elapsed >= total) { Sound.bell(); end(); }
    }, 250);
  }
};
