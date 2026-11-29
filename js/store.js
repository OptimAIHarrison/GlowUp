/* State, dates, planning, workout generation and gamification. No DOM code here. */
const KEY = 'glowup.v1', OLD_KEY = 'stride.v1';
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d, 12); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate()+n); return iso(d); };
const today = () => iso(new Date());
const weekday = s => parse(s).getDay();
const toMin = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
const toTime = m => `${pad(Math.floor(m/60))}:${pad(m%60)}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

function starterTemplate() {
  const s = (type, start, mins, extra = {}) => ({ id: uid(), type, start, mins, location: '', notes: '', ...extra });
  const full = { focus: ['full'], level: 1 };
  return {
    1: [s('calisthenics','06:00',30,full), s('meditation','20:30',10)],
    2: [s('cycle','06:00',60), s('meditation','20:30',10)],
    3: [s('yoga','06:00',20), s('tennis','18:00',60)],
    4: [s('calisthenics','06:00',30,{ focus:['legs','glutes'], level:1 }), s('meditation','20:30',10)],
    5: [s('yoga','06:30',20), s('meditation','20:00',10)],
    6: [s('cycle','07:00',90)],
    0: [s('yoga','08:00',20)]
  };
}
function fresh() {
  return {
    version: 1, startDate: today(),
    settings: { theme: 'auto', challenge: normChallenge(), voiceName: '', voiceRate: .86, name: '', dayStart: '05:00', dayEnd: '21:00', weekStart: 1, clock: '12', sound: true, voice: true, reminders: false, lead: 10, pledge: '' },
    goals: { cycle: { n: 2, mins: 150 }, tennis: { n: 1, mins: 60 }, calisthenics: { n: 2, mins: 60 }, yoga: { n: 3, mins: 60 }, meditation: { n: 4, mins: 40 }, other: { n: 0, mins: 0 } },
    template: starterTemplate(), defaultDay: [], days: {}, logs: [], programmes: [], favourites: [], reviews: {}
  };
}

const Store = {
  s: null,
  load() {
    try { const raw = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY); this.s = raw ? JSON.parse(raw) : fresh(); }
    catch (e) { this.s = fresh(); }
    this.s.settings.theme ||= 'auto';
    this.s.defaultDay ||= [];
    this.s.settings.challenge = normChallenge(this.s.settings.challenge);
    this.freeze(); this.save();
  },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); this.saveError = false; this.onSave?.(); }
    catch (e) { this.saveError = true; }
  },
  /* Lock in past days and today, so editing the default week never rewrites history. */
  freeze() {
    for (let d = this.s.startDate; d <= today(); d = addDays(d, 1))
      if (!this.s.days[d]) this.s.days[d] = this.fromTemplate(d);
  },
  /* The default week, with any programme workout for that date taking the place of default calisthenics. */
  fromTemplate(date) {
    const prog = this.s.programmes.map(g => g.sessions?.[date]).filter(Boolean);
    const base = (this.s.template[weekday(date)] || []).filter(x => !(prog.length && x.type === 'calisthenics'));
    return [...base, ...prog].map(x => ({ ...x }));
  },
  plan(date) {
    if (this.s.days[date]) return this.s.days[date];
    return date < this.s.startDate ? [] : this.fromTemplate(date);
  },
  editable(date) { if (!this.s.days[date]) this.s.days[date] = this.plan(date).map(x => ({ ...x })); return this.s.days[date]; },
  logFor(date, sessionId) { return this.s.logs.find(l => l.date === date && l.sessionId === sessionId); },
  addLog(log) {
    if (log.sessionId) this.s.logs = this.s.logs.filter(l => !(l.date === log.date && l.sessionId === log.sessionId));
    this.s.logs.push({ id: uid(), ...log }); this.save();
  },
  /* Match an activity done in a player to a planned session of the same type that is still open. */
  openSession(date, type, id) {
    const open = this.plan(date).filter(x => x.type === type && !this.logFor(date, x.id));
    return open.find(x => x.id === id) || open[0];
  },
  weekStartOf(date) { return addDays(date, -((weekday(date) - this.s.settings.weekStart + 7) % 7)); },
  weekDates(date) { const a = this.weekStartOf(date); return [0,1,2,3,4,5,6].map(i => addDays(a, i)); },
  weekTotals(date) {
    const set = new Set(this.weekDates(date)), t = {};
    Object.keys(TYPES).forEach(k => t[k] = { n: 0, mins: 0, km: 0 });
    this.s.logs.filter(l => set.has(l.date) && l.status === 'done' && t[l.type]).forEach(l => { t[l.type].n++; t[l.type].mins += l.mins || 0; t[l.type].km += l.km || 0; });
    return t;
  },
  goalsMet(date) {
    const t = this.weekTotals(date), active = Object.entries(this.s.goals).filter(([,g]) => g.n > 0 || g.mins > 0);
    return active.length > 0 && active.every(([k,g]) => t[k].n >= g.n && t[k].mins >= g.mins);
  },
  dayState(date) {
    const plan = this.plan(date).filter(x => !TYPES[x.type]?.block);
    const done = plan.filter(x => this.logFor(date, x.id)?.status === 'done').length;
    const any = this.s.logs.some(l => l.date === date && l.status === 'done');
    return { planned: plan.length, done, any, complete: plan.length ? done === plan.length : any };
  },
  stats() {
    const done = this.s.logs.filter(l => l.status === 'done');
    const dates = [...new Set([...done.map(l => l.date), this.s.startDate])].sort();
    let streak = 0, best = 0, perfect = 0;
    for (let d = dates[0]; d <= today(); d = addDays(d, 1)) {
      const st = this.dayState(d);
      if (st.complete) { streak++; if (st.planned) perfect++; }
      else if (st.planned && d < today()) streak = 0;   // rest days and an unfinished today do not break it
      best = Math.max(best, streak);
    }
    const mins = done.reduce((a,l) => a + (l.mins || 0), 0);
    const planned = done.filter(l => l.sessionId).length;
    const weeks = [...new Set(done.map(l => this.weekStartOf(l.date)))].filter(w => this.goalsMet(w)).length;
    const xp = mins + planned * 20 + perfect * 50 + weeks * 200;
    const level = Math.floor(Math.sqrt(xp / 100)) + 1;
    const count = t => done.filter(l => l.type === t).length;
    const total = t => done.filter(l => l.type === t).reduce((a,l) => a + (l.mins || 0), 0);
    const km = done.reduce((a,l) => a + (l.km || 0), 0);
    const badges = [
      ['star','First step','Complete 1 session', done.length, 1],
      ['flame','On a roll','3-day streak', best, 3],
      ['flame','Full week','7-day streak', best, 7],
      ['peak','Unstoppable','30-day streak', best, 30],
      ['sun','Early bird','5 sessions before 7 am', done.filter(l => l.time && l.time < '07:00').length, 5],
      ['cycle','Road warrior','10 rides', count('cycle'), 10],
      ['cycle','Century','100 km cycled', Math.floor(km), 100],
      ['tennis','Match fit','10 tennis sessions', count('tennis'), 10],
      ['calisthenics','Body builder','10 calisthenics workouts', count('calisthenics'), 10],
      ['yoga','Flow state','10 yoga sessions', count('yoga'), 10],
      ['meditation','Still mind','100 minutes meditating', total('meditation'), 100],
      ['target','Goal getter','Hit all weekly goals', weeks, 1],
      ['star','Consistent','Hit weekly goals 4 times', weeks, 4],
      ['target','1,000 minutes','Move for 1,000 minutes', mins, 1000]
    ].map(([icon,name,desc,have,need]) => ({ icon, name, desc, have: Math.min(have, need), need, earned: have >= need }));
    return { streak, best, xp, level, floor: 100*(level-1)**2, next: 100*level**2, mins, badges, count: done.length };
  },
  missed() {
    const out = [];
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today(), -i);
      if (d < this.s.startDate) break;
      this.plan(d).filter(x => !TYPES[x.type]?.block && !this.logFor(d, x.id)).forEach(x => out.push({ date: d, session: x }));
    }
    return out;
  }
};

/* ---------- Calisthenics generator ---------- */
function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
/* opts: {focus:[], mins, level, lowImpact, seed, week} */
function buildWorkout(o) {
  const R = rng(o.seed), level = +o.level || 1, week = o.week || 0;
  const focus = o.focus?.length ? o.focus : ['full'];
  const shuffle = a => a.map(x => [R(), x]).sort((x,y) => x[0]-y[0]).map(x => x[1]);
  const allowed = e => e.level <= level && !(o.lowImpact && e.jump) && !e.warm && !e.cool;
  // "Full body" rotates through every area so each session stays balanced.
  const areas = focus.includes('full') ? ['legs','upper','core','glutes','fat'] : focus;
  const pools = areas.map(f => shuffle(EXERCISES.filter(e => allowed(e) && e.areas.includes(f)))
    .sort((a,b) => level > 1 ? b.level - a.level : 0));
  const total = o.mins * 60;
  const work = Math.min(60, [0,30,40,45][level] + week * 2), rest = [0,20,15,15][level];
  const warmEach = o.mins < 15 ? 30 : 45;
  const warm = ['march','armcircle', focus.some(f => f === 'legs' || f === 'glutes') ? 'goodmorning' : 'stepjack'];
  const cool = shuffle(EXERCISES.filter(e => e.cool)).slice(0, o.mins < 20 ? 2 : 3).map(e => e.id);
  const mainSecs = total - warm.length*(warmEach+5) - cool.length*(warmEach+5);
  const slots = Math.max(3, Math.round(mainSecs / (work + rest)));
  const want = Math.min(slots, o.mins <= 15 ? 5 : o.mins <= 30 ? 7 : 9);
  const picked = [];
  for (let i = 0; picked.length < want && i < 200; i++) {
    const next = pools[i % pools.length].find(e => !picked.includes(e));
    if (next) picked.push(next);
  }
  const byId = id => EXERCISES.find(e => e.id === id);
  const target = e => {
    if (e.kind === 'time') return null;
    const reps = Math.round(e.amount * [0,1,1.3,1.6][level] * (1 + week * .08));
    return `${reps} reps${e.side ? ' each side' : ''}`;
  };
  const step = (e, phase, secs, r) => ({ id: e.id, phase, secs, rest: r, target: target(e) });
  return [
    ...warm.map(id => step(byId(id), 'Warm-up', warmEach, 5)),
    ...Array.from({ length: slots }, (_, i) => step(picked[i % picked.length], `Round ${Math.floor(i / picked.length) + 1}`, work, rest)),
    ...cool.map(id => step(byId(id), 'Cool-down', warmEach, 5))
  ];
}
/* ---------- Push-up and sit-up challenge ---------- */
function normChallenge(c = {}) {
  const num = (v, def, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v) || def));
  return { reps: num(c?.reps, 50, 10, 300), perSet: num(c?.perSet, 10, 5, 50), pace: num(c?.pace, 3, 2, 6), rest: num(c?.rest, 30, 10, 180), knees: !!c?.knees };
}
const setSizes = c => Array.from({ length: Math.ceil(c.reps / c.perSet) }, (_, i) => Math.min(c.perSet, c.reps - i * c.perSet));
function buildChallenge(options) {
  const c = normChallenge(options), sizes = setSizes(c);
  const steps = sizes.flatMap((n, i) => [c.knees ? 'kneepush' : 'pushup', 'situp'].map(id =>
    ({ id, phase: `Set ${i+1} of ${sizes.length}`, secs: n * c.pace, rest: c.rest, target: `${n} reps`, reps: n, hold: true })));
  steps[steps.length-1].rest = 0;
  return steps;
}
const challengeSecs = c => buildChallenge(c).reduce((a,s) => a + s.secs + s.rest, 5);
const challengeName = c => `${c.reps} ${c.knees ? 'knee ' : ''}push-ups and ${c.reps} sit-ups`;
const workoutMins = steps => Math.round(steps.reduce((a,s) => a + s.secs + s.rest, 0) / 60);
