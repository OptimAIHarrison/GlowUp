/* Views and actions. Every button has data-act; see `actions`. */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(u) ? esc(u) : '#';
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const fmtTime = t => { if (Store.s.settings.clock === '24') return t; const m = toMin(t), h = Math.floor(m/60); return `${h%12||12}:${pad(m%60)} ${h<12?'am':'pm'}`; };
const fmtDate = (d, o = { weekday:'short', day:'numeric', month:'short' }) => parse(d).toLocaleDateString('en-AU', o);
const weekNum = d => { const x = parse(d); x.setDate(x.getDate() + 3 - (x.getDay()+6)%7); const j = new Date(x.getFullYear(),0,4,12); return 1 + Math.round(((x-j)/864e5 - 3 + (j.getDay()+6)%7)/7); };
const chip = (act, val, label, on) => `<button class="chip ${on?'on':''}" aria-pressed="${on}" data-act="${act}" data-v="${val}">${label}</button>`;
const options = (list, sel) => list.map(([v,l]) => `<option value="${v}" ${String(v)===String(sel)?'selected':''}>${l}</option>`).join('');
const minsList = [10,15,20,25,30,35,40,45,60].map(m => [m, `${m} min`]);

const ui = {
  tab: 'today', dayMode: 'day', trainTab: 'challenge', applyDays: [1,2,3,4,5], date: today(), weekMode: 'week', span: 7,
  videoIds: null,
  build: { focus: ['full'], mins: 20, level: 1, lowImpact: false, shuffle: 0, open: null },
  prog: { weeks: 4, days: [1,3,5], time: '06:00' },
  yogaTag: 'All',
  med: { mins: 10, mode: 'silent', script: 'breath', interval: 0, breath: false }
};

/* ---------- views ---------- */
const isBlock = x => !!TYPES[x.type]?.block;
const titleOf = x => x.title || TYPES[x.type].name;
const endOf = x => toTime(Math.min(1439, toMin(x.start) + x.mins));
const tint = k => `--c:${TYPES[k].color};--on:${TYPES[k].on || '#fff'}`;
const badgeIcon = k => `<span class="tile">${icon(k)}</span>`;
const duration = m => m < 60 ? `${m} min` : `${Math.floor(m/60)} h${m%60 ? ` ${m%60} min` : ''}`;

function sessionCard(date, x) {
  const block = isBlock(x), log = Store.logFor(date, x.id), future = date > today();
  const status = block ? '' : log ? (log.status === 'done' ? 'done' : 'skipped') : date < today() ? 'missed' : '';
  const detail = [x.challenge ? challengeName(x.challenge) : x.type === 'calisthenics' ? (x.focus||['full']).map(f => FOCUS[f]).join(' + ') : '', x.week != null ? `Week ${x.week+1}` : '', log?.location || x.location, log?.km ? `${log.km} km` : '', log?.status === 'skipped' ? `Skipped: ${log.reason}` : (log?.notes || x.notes)].filter(Boolean).map(esc).join(', ');
  const go = { calisthenics: 'Start workout', meditation: 'Meditate', yoga: 'Choose video' }[x.type];
  return `<article class="session ${status} ${block ? 'blocked' : ''}" style="${tint(x.type)}">
    <div class="row">${badgeIcon(x.type)}<div class="grow"><strong>${esc(titleOf(x))}</strong>
    <small>${block ? `${fmtTime(x.start)} to ${fmtTime(endOf(x))}` : `${fmtTime(x.start)}, ${duration(log?.status === 'done' ? log.mins : x.mins)}`}</small>${detail ? `<small>${detail}</small>` : ''}</div>
    ${status ? `<span class="pill ${status}">${status === 'done' ? 'Done' : status === 'skipped' ? 'Skipped' : 'Missed'}</span>` : ''}</div>
    <div class="row actions">
      ${!block && !log && go && date === today() ? `<button class="primary" data-act="go" data-id="${x.id}" data-date="${date}">${go}</button>` : ''}
      ${!block && !log && !future ? `<button data-act="log" data-id="${x.id}" data-date="${date}">Log it</button><button class="ghost" data-act="skip" data-id="${x.id}" data-date="${date}">Skip</button>` : ''}
      ${!block && log ? `<button class="ghost" data-act="unlog" data-id="${x.id}" data-date="${date}">Undo</button>` : ''}
      <button class="ghost" data-act="edit" data-id="${x.id}" data-date="${date}">Edit</button></div>
  </article>`;
}

/* The whole day as one strip, day start to day end. */
function dayStrip(d, plan) {
  const S = Store.s.settings, a = toMin(S.dayStart), span = toMin(S.dayEnd) - a;
  const pos = m => Math.max(0, Math.min(100, (m - a) / span * 100));
  const now = new Date(), n = now.getHours()*60 + now.getMinutes();
  const ordered = [...plan].sort((x,y) => isBlock(y) - isBlock(x));
  return `<div class="strip" role="img" aria-label="${esc(plan.map(x => `${titleOf(x)} at ${fmtTime(x.start)}`).join(', ') || 'Nothing planned')}">
    ${ordered.map(x => `<i class="${isBlock(x) ? 'blocked' : ''}" style="${tint(x.type)};left:${pos(toMin(x.start))}%;width:${Math.max(1.5, pos(toMin(x.start)+x.mins) - pos(toMin(x.start)))}%"></i>`).join('')}
    ${d === today() && n >= a && n <= a+span ? `<b style="left:${pos(n)}%"></b>` : ''}</div>
    <div class="strip-ends"><span>${fmtTime(S.dayStart)}</span><span>${fmtTime(toTime(Math.round((a + span/2)/60)*60))}</span><span>${fmtTime(S.dayEnd)}</span></div>`;
}

/* Hour-by-hour list from day start to day end. `attr` says where a new item should be added. */
function timeline(plan, attr, card, isToday) {
  const S = Store.s.settings, from = Math.floor(toMin(S.dayStart)/60), to = Math.ceil(toMin(S.dayEnd)/60);
  const nowH = new Date().getHours();
  let rows = '';
  for (let h = from; h <= to; h++) {
    const here = plan.filter(x => { const xh = Math.floor(toMin(x.start)/60); return xh === h || (h === from && xh < from) || (h === to && xh > to); });
    const running = plan.filter(x => toMin(x.start) < h*60 && toMin(x.start) + x.mins > h*60 && !here.includes(x));
    const label = fmtTime(toTime(h*60)).replace(':00','');
    rows += `<div class="slot ${isToday && h === nowH ? 'now' : ''}"><time>${label}</time><div class="grow">
      ${running.map(x => `<div class="running ${isBlock(x) ? 'blocked' : ''}" style="${tint(x.type)}">${esc(titleOf(x))} until ${fmtTime(endOf(x))}</div>`).join('')}
      ${here.map(card).join('')}
      ${!here.length && !running.length && h*60 < toMin(S.dayEnd) ? `<button class="add-slot" data-act="add" ${attr} data-time="${toTime(Math.max(h*60, toMin(S.dayStart)))}" aria-label="Add at ${label}">${icon('other')}</button>` : ''}</div></div>`;
  }
  return `<div class="timeline">${rows}</div>`;
}
const byStart = list => [...list].sort((a,b) => a.start.localeCompare(b.start));
const daySwitch = () => `<div class="seg wide-seg">${chip('daymode','day','My day',ui.dayMode==='day')}${chip('daymode','default','Default day',ui.dayMode==='default')}</div>`;

function viewDefaultDay() {
  const plan = byStart(Store.s.defaultDay), S = Store.s.settings;
  const order = [0,1,2,3,4,5,6].map(i => (S.weekStart + i) % 7);
  return `${daySwitch()}
    <h2>Default day</h2><p class="muted">Your typical day. Build it once, then use it on any date or on days in your default week.</p>
    <div class="row actions"><button class="primary" data-act="add" data-tpl="day" data-time="${S.dayStart}">Add to default day</button></div>
    ${timeline(plan, 'data-tpl="day"', x => `<button class="mini ${isBlock(x) ? 'blocked' : ''}" style="${tint(x.type)}" data-act="edit" data-tpl="day" data-id="${x.id}">${badgeIcon(x.type)}<span><strong>${esc(titleOf(x))}</strong><small>${fmtTime(x.start)} to ${fmtTime(endOf(x))}</small></span></button>`, false)}
    <section class="panel"><h3>Use this day every week</h3><p class="muted">Pick the days in your default week that should look like this.</p>
      <div class="chips days">${order.map(w => chip('applyday',w,DAYS[w].slice(0,3),ui.applyDays.includes(w))).join('')}</div>
      <button class="primary wide" data-act="dayto">Apply to default week</button></section>`;
}

function viewToday() {
  if (ui.dayMode === 'default') return viewDefaultDay();
  const d = ui.date, S = Store.s.settings, st = Store.stats(), day = Store.dayState(d);
  const plan = byStart(Store.plan(d));
  const extras = Store.s.logs.filter(l => l.date === d && !plan.some(x => x.id === l.sessionId));
  const missed = Store.missed(), left = day.planned - day.done;
  let headline = !day.planned ? 'Rest day' : !left ? 'All done. Nice one.' : d < today() ? `${left} not done` : `${left} to go`;
  if (S.name && d === today()) headline = `${esc(S.name)}, ${headline.charAt(0).toLowerCase()}${headline.slice(1)}`;
  return `${daySwitch()}
    <section class="hero">
      <div class="row"><b class="datenum">${parse(d).getDate()}</b><div class="grow"><h2>${fmtDate(d,{weekday:'long'})}</h2><p>${fmtDate(d,{month:'long'})}, week ${weekNum(d)}</p></div>
      <div class="streak" title="Current streak">${icon('flame')}<b>${st.streak}</b><small>day streak</small></div></div>
      <p class="headline">${headline}</p>${dayStrip(d, plan)}</section>
    ${S.pledge ? `<p class="pledge">${esc(S.pledge)}</p>` : ''}
    ${missed.length && d === today() ? `<div class="alert"><span><strong>${missed.length} session${missed.length>1?'s':''} unaccounted for</strong> in the last 7 days. Log or skip ${missed.length>1?'them':'it'}.</span><button data-act="goto" data-date="${missed[0].date}">Review</button></div>` : ''}
    <div class="datenav"><button data-act="shift" data-v="-1" aria-label="Previous day">${icon('left')}</button><input type="date" value="${d}" data-change="date" aria-label="Date"><button data-act="shift" data-v="1" aria-label="Next day">${icon('right')}</button>${d !== today() ? '<button data-act="goto" data-date="'+today()+'">Today</button>' : ''}</div>
    <div class="row actions"><button class="primary" data-act="add" data-date="${d}">Add to day</button>${d <= today() ? `<button data-act="adhoc" data-date="${d}">Log extra activity</button>` : ''}</div>
    ${timeline(plan, `data-date="${d}"`, x => sessionCard(d, x), d === today())}
    <div class="row actions"><button data-act="saveday">Save as default day</button>${d >= today() ? '<button data-act="useday">Use default day</button>' : ''}</div>
    ${extras.length ? `<h3>Extra activity</h3>${extras.map(l => `<article class="item row" style="${tint(l.type)}">${badgeIcon(l.type)}<div class="grow"><strong>${TYPES[l.type].name}</strong><small>${[duration(l.mins), l.km ? `${l.km} km` : '', l.location, l.notes].filter(Boolean).map(esc).join(', ')}</small></div><button class="ghost" data-act="dellog" data-id="${l.id}">Delete</button></article>`).join('')}` : ''}`;
}

function goalBars(date) {
  const t = Store.weekTotals(date);
  const rows = Object.entries(Store.s.goals).filter(([k,g]) => !TYPES[k].block && (g.n || g.mins)).map(([k,g]) => {
    const parts = [g.n ? Math.min(1, t[k].n/g.n) : 1, g.mins ? Math.min(1, t[k].mins/g.mins) : 1];
    return `<div class="goal" style="--c:${TYPES[k].color}"><div class="row"><span class="grow name">${icon(k)} ${TYPES[k].name}</span><small>${g.n ? `${t[k].n}/${g.n} sessions` : ''}${g.n && g.mins ? ', ' : ''}${g.mins ? `${t[k].mins}/${g.mins} min` : ''}</small></div><div class="bar"><i style="width:${(parts[0]+parts[1])*50}%"></i></div></div>`;
  }).join('');
  return rows || '<p class="muted">No weekly goals set. Add them under Settings.</p>';
}

/* Side-by-side lanes for sessions that overlap. */
function lanes(list) {
  const out = []; let group = [], ends = [], groupEnd = 0;
  const flush = () => { group.forEach(g => out.push({ ...g, of: ends.length })); group = []; ends = []; };
  [...list].sort((a,b) => toMin(a.start) - toMin(b.start) || b.mins - a.mins).forEach(x => {
    const s = toMin(x.start), e = s + Math.max(x.mins, 30);
    if (s >= groupEnd) flush();
    let lane = ends.findIndex(v => v <= s); if (lane < 0) lane = ends.length;
    ends[lane] = e; groupEnd = Math.max(groupEnd, e); group.push({ x, lane });
  });
  flush(); return out;
}

function viewWeek() {
  const tpl = ui.weekMode === 'default', S = Store.s.settings;
  const week = Store.weekDates(ui.date);
  let from = Math.max(0, week.indexOf(ui.date)); from = Math.min(from, 7 - ui.span);
  const dates = week.slice(from, from + ui.span);
  const cols = dates.map(d => tpl ? { w: weekday(d), list: Store.s.template[weekday(d)] || [] } : { w: weekday(d), date: d, list: Store.plan(d) });
  const start = Math.floor(toMin(S.dayStart)/60)*60, end = Math.ceil(toMin(S.dayEnd)/60)*60, H = 46;
  const y = m => (m - start) / 60 * H;
  const hours = Array.from({ length: (end-start)/60 + 1 }, (_,i) => start + i*60);
  const now = new Date(), n = now.getHours()*60 + now.getMinutes();
  const key = c => tpl ? `data-tpl="${c.w}"` : `data-date="${c.date}"`;
  const head = cols.map(c => tpl ? `<div class="dayhead"><span>${DAYS[c.w].slice(0,3)}</span></div>`
    : `<button class="dayhead ${c.date === today() ? 'today' : ''}" data-act="goto" data-date="${c.date}" aria-label="Open ${fmtDate(c.date,{weekday:'long',day:'numeric',month:'long'})}"><span>${DAYS[c.w].slice(0,3)}</span><b>${parse(c.date).getDate()}</b></button>`).join('');
  const body = cols.map(c => `<div class="col ${c.date === today() ? 'today' : ''}">
      ${hours.slice(0,-1).flatMap(h => [h, h+30]).filter(m => m >= toMin(S.dayStart) && m < toMin(S.dayEnd)).map(m => `<button class="cell" style="top:${y(m)}px;height:${H/2}px" data-act="add" ${key(c)} data-time="${toTime(m)}" tabindex="${m % 60 ? -1 : 0}" aria-label="Add on ${DAYS[c.w]} at ${fmtTime(toTime(m))}"></button>`).join('')}
      ${lanes(c.list).map(({ x, lane, of }) => { const s = Math.max(start, toMin(x.start)), e = Math.min(end, toMin(x.start) + x.mins), l = !tpl && Store.logFor(c.date, x.id);
        const state = l ? l.status : !tpl && !isBlock(x) && c.date < today() ? 'missed' : '';
        const h = Math.max(23, y(Math.max(e, s)) - y(s) - 2);
        return `<button class="block ${isBlock(x) ? 'blocked' : ''} ${state}" style="${tint(x.type)};top:${Math.min(y(s), y(end)-h)+1}px;height:${h}px;left:${lane/of*100}%;width:${100/of}%" data-act="block" ${key(c)} data-id="${x.id}" aria-label="${esc(titleOf(x))}, ${DAYS[c.w]} ${fmtTime(x.start)}, ${duration(x.mins)}${state ? `, ${state}` : ''}">
          ${icon(x.type)}<span>${esc(titleOf(x))}</span>${h > 50 ? `<small>${fmtTime(x.start).replace(/:00| [ap]m/g,'')}</small>` : ''}${state === 'done' ? `<em>${icon('check')}</em>` : state === 'missed' ? `<em>${icon('alert')}</em>` : ''}</button>`; }).join('')}
      ${c.date === today() && n >= start && n <= end ? `<div class="nowline" style="top:${y(n)}px"></div>` : ''}</div>`).join('');
  const range = `${fmtDate(week[0],{day:'numeric',month:'short'})} to ${fmtDate(week[6],{day:'numeric',month:'short'})}`;
  return `<div class="planhead"><div class="grow"><h2>${tpl ? 'Default week' : week.includes(today()) ? 'This week' : `Week ${weekNum(week[0])}`}</h2><p class="muted">${tpl ? 'Repeats every week from tomorrow' : `${range}, week ${weekNum(week[0])}`}</p></div>
      ${tpl ? '' : `<button data-act="shift" data-v="-7" aria-label="Previous week">${icon('left')}</button>${week.includes(today()) ? '' : `<button data-act="thisweek">Today</button>`}<button data-act="shift" data-v="7" aria-label="Next week">${icon('right')}</button>`}</div>
    <div class="row switches"><div class="seg">${chip('weekmode','week','Planner',!tpl)}${chip('weekmode','default','Default week',tpl)}</div><div class="seg">${chip('span',7,'7 days',ui.span===7)}${chip('span',3,'3 days',ui.span===3)}</div></div>
    ${ui.span === 3 ? `<div class="chips daypick">${week.map((d,i) => `<button class="chip ${i >= from && i < from+3 ? 'on' : ''}" data-act="pick" data-date="${d}">${DAYS[weekday(d)].slice(0,3)}</button>`).join('')}</div>` : ''}
    <div class="planner" style="--days:${cols.length};--h:${H}px">
      <div class="heads"><span></span>${head}</div>
      <div class="grid-body" style="height:${y(end)}px"><div class="gutter">${hours.map(m => `<time style="top:${y(m)}px">${fmtTime(toTime(m)).replace(':00','').replace(' ','')}</time>`).join('')}</div>${body}</div></div>
    <p class="muted hint">Tap an empty space to add. Tap a block to open it.</p>
    <div class="row actions"><button class="primary" data-act="newblock">Add to week</button>
      ${tpl ? '<button data-act="applydefault">Apply to rest of this week</button>' : '<button data-act="savedefault">Save as default week</button><button data-act="applydefault">Reset to default</button><button data-act="ics">Add to calendar</button>'}</div>
    <div class="legend">${Object.entries(TYPES).map(([k,t]) => `<span class="${t.block ? 'blocked' : ''}" style="${tint(k)}"><i></i>${t.name}</span>`).join('')}</div>
    ${tpl ? '' : `<section class="panel"><h3>Weekly goals</h3>${goalBars(ui.date)}</section>`}`;
}

function currentWorkouts() {
  const b = ui.build;
  return ['A','B','C'].map(n => ({ n, seed: `${[...b.focus].sort()}-${b.mins}-${b.level}-${b.lowImpact}-${b.shuffle}-${n}` }))
    .map(o => ({ ...o, steps: buildWorkout({ ...b, seed: o.seed }) }));
}
function viewTrain() {
  const b = ui.build, p = ui.prog;
  const cards = currentWorkouts().map((w,i) => {
    const names = [...new Set(w.steps.filter(s => s.phase.startsWith('Round')).map(s => s.id))].map(id => EXERCISES.find(e => e.id === id));
    return `<article class="panel"><div class="row"><div class="grow"><strong>Option ${w.n}</strong><small>About ${workoutMins(w.steps)} min, ${names.length} exercises</small></div><button class="primary" data-act="startopt" data-v="${i}">Start</button></div>
      <small>${names.map(e => e.name).join(', ')}</small><button class="link" data-act="detail" data-v="${i}">${b.open === i ? 'Hide' : 'See'} full session</button>
      ${b.open === i ? `<ol class="plan">${w.steps.map(s => { const e = EXERCISES.find(x => x.id === s.id); return `<li><button class="link" data-act="howto" data-v="${e.id}">${e.name}</button><small>${s.phase}, ${s.secs}s${s.target ? `, ${s.target}` : ''}</small></li>`; }).join('')}</ol>` : ''}</article>`;
  }).join('');
  const c = Store.s.settings.challenge, sizes = setSizes(c), secs = challengeSecs(c);
  const even = sizes.every(n => n === sizes[0]);
  const challenge = `<section class="challenge"><h2>Push-up and sit-up challenge</h2>
      <div class="stepper"><button data-act="reps" data-v="-10" aria-label="10 fewer reps">${icon('minus')}</button><div><b>${c.reps}</b><span>of each</span></div><button data-act="reps" data-v="10" aria-label="10 more reps">${icon('other')}</button></div>
      <div class="chips center">${[50,60,70,80,90,100].map(n => chip('repset',n,n,c.reps===n)).join('')}</div>
      <p class="summary"><b>${sizes.length} sets${even ? ` of ${sizes[0]}` : ''}</b> each, about <b>${clockText(secs)}</b></p>
      ${even ? '' : `<p class="center">Sets: ${sizes.join(', ')}</p>`}
      <div class="grid"><label>Reps per set<select data-change="settings.challenge.perSet">${options([5,10,15,20,25].map(n=>[n,n]),c.perSet)}</select></label>
      <label>Rest<select data-change="settings.challenge.rest">${options([15,30,45,60,90].map(n=>[n,`${n} seconds`]),c.rest)}</select></label>
      <label>Pace<select data-change="settings.challenge.pace">${options([[2,'Quick, 2s a rep'],[3,'Steady, 3s a rep'],[4,'Slow, 4s a rep']],c.pace)}</select></label>
      <label class="check"><input type="checkbox" data-change="settings.challenge.knees" ${c.knees?'checked':''}> Push-ups on knees</label></div>
      <div class="row actions"><button class="go grow" data-act="startchallenge">${icon('play')} Start</button><button data-act="planchallenge">Add to planner</button></div></section>`;
  const choices = `<label>Work on (pick any)</label><div class="chips">${Object.entries(FOCUS).map(([k,v]) => chip('focus',k,v,b.focus.includes(k))).join('')}</div>
      <div class="grid"><label>Duration<select data-change="build.mins">${options(minsList,b.mins)}</select></label><label>Level<select data-change="build.level">${options(Object.entries(LEVELS),b.level)}</select></label></div>
      <label class="check"><input type="checkbox" data-change="build.lowImpact" ${b.lowImpact?'checked':''}> Low impact (no jumping)</label>`;
  const sections = {
    challenge: () => challenge,
    build: () => `<h2>Build a workout</h2><div class="panel">${choices}</div>
      <div class="row"><h3 class="grow">Your options</h3><button data-act="shuffle">${icon('refresh')} New mix</button></div>${cards}`,
    programme: () => `<h2>Make a programme</h2><p class="muted">Choose what to work on, then how long and which days. Reps and work time step up each week.</p>
      <div class="panel">${choices}</div>
    <div class="panel"><h3>Schedule it</h3>
      <div class="grid"><label>Length<select data-change="prog.weeks">${options([1,2,4,6,8,12].map(n=>[n,`${n} week${n>1?'s':''}`]),p.weeks)}</select></label><label>Start time<input type="time" value="${p.time}" data-change="prog.time"></label></div>
      <label>Training days</label><div class="chips">${[1,2,3,4,5,6,0].map(w => chip('progday',w,DAYS[w].slice(0,3),p.days.includes(w))).join('')}</div>
      <button class="primary" data-act="makeprog">Add programme to my plan</button>
      ${Store.s.programmes.map(g => { const all = g.dates.length, done = g.dates.filter(d => Store.s.logs.some(l => l.date === d && l.status === 'done' && l.programme === g.id)).length;
        return `<div class="goal" style="--c:var(--court)"><div class="row"><div class="grow"><strong>${esc(g.name)}</strong><small>${done}/${all} workouts, from ${fmtDate(g.dates[0])}</small></div><button class="ghost" data-act="delprog" data-id="${g.id}">Remove</button></div><div class="bar"><i style="width:${done/all*100}%"></i></div></div>`; }).join('')}</div>`,
    library: () => `<h2>Exercises</h2><p class="muted">Tap one for the animation, steps and a timer.</p><div class="library">${EXERCISES.map(e => `<button data-act="howto" data-v="${e.id}"><strong>${e.name}</strong><small>${e.areas.map(k => FOCUS[k]).join(', ')}</small></button>`).join('')}</div>`
  };
  const heads = [['challenge','target','Challenge'],['build','calisthenics','Build a workout'],['programme','planner','Make a programme'],['library','yoga','Exercises']];
  return `<div class="heads-nav" role="group" aria-label="Training sections">${heads.map(([k,i,l]) => `<button class="${ui.trainTab===k?'on':''}" aria-pressed="${ui.trainTab===k}" data-act="traintab" data-v="${k}">${icon(i)}<span>${l}</span></button>`).join('')}</div>
    ${sections[ui.trainTab]()}
    <p class="muted">Targeted moves build those muscles, but fat loss happens across the whole body. Stop if anything hurts, and check with a doctor before starting if you have a health concern.</p>`;
}

const videoId = url => String(url).match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/)?.[1];
function viewYoga() {
  const tags = ['All', ...new Set(YOGA.map(y => y.tag))];
  const list = YOGA.filter(y => ui.yogaTag === 'All' || y.tag === ui.yogaTag);
  const card = (y, extra = '') => { const id = videoId(y.url);
    return `<article class="video-card">${id ? `<button class="thumb" data-act="watch" data-id="${id}" data-v="${esc(y.name)}" data-mins="${y.mins||20}" aria-label="Play ${esc(y.name)}"><img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><span>${icon('play')}</span></button>` : ''}
      <div class="row"><div class="grow"><strong>${esc(y.name)}</strong><small>${y.tag ? esc(y.tag) : 'Saved'}${y.mins ? `, about ${y.mins} min` : ''}</small></div>${id ? '' : `<a class="btn" href="${safeUrl(y.url)}" target="_blank" rel="noopener">Open</a>`}</div>
      ${extra ? `<div class="row actions">${extra}</div>` : ''}</article>`; };
  const inApp = list.filter(y => y.id), more = list.filter(y => !y.id);
  return `<h2>Yoga With Adriene</h2><div class="chips">${tags.map(t => chip('yogatag',t,t,ui.yogaTag===t)).join('')}</div>
    <div class="videos">${inApp.map(y => card(y)).join('')}</div>
    <h3>My favourites</h3><div class="videos">${Store.s.favourites.map(f => card(f, `<button class="ghost" data-act="delfav" data-id="${f.id}">Remove</button>`)).join('')}</div>
    <form class="panel" data-form="fav"><p class="muted">Paste any YouTube video link and it plays here in GlowUp.</p><label>Name<input name="name" required></label><label>YouTube link<input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…"></label><label>Minutes<input name="mins" type="number" min="1" max="180" value="20"></label><button class="primary">Save favourite</button></form>
    ${more.length ? `<h3>Browse more on her channel</h3><p class="muted">These open YouTube. Save a video above to play it here.</p>${more.map(y => card(y)).join('')}` : ''}
    <button data-act="yogadone" data-v="Yoga" data-mins="20">Log yoga done elsewhere</button>`;
}

function viewMed() {
  const m = ui.med;
  return `<div class="panel"><h2>Meditation</h2><div class="chips">${chip('medmode','silent','Silent',m.mode==='silent')}${chip('medmode','guided','Guided',m.mode==='guided')}</div>
    <label>Time</label><div class="chips">${[3,5,10,15,20,30,45].map(n => chip('medmins',n,`${n} min`,m.mins===n)).join('')}</div>
    ${m.mode === 'guided' ? `<label>Practice<select data-change="med.script">${options(Object.entries(SCRIPTS).map(([k,v])=>[k,v.name]),m.script)}</select></label><p class="muted">Spoken by your device's voice, with the words on screen.</p>`
      : `<label>Interval bell<select data-change="med.interval">${options([[0,'Off'],[1,'Every minute'],[5,'Every 5 minutes'],[10,'Every 10 minutes']],m.interval)}</select></label>`}
    <label class="check"><input type="checkbox" data-change="med.breath" ${m.breath?'checked':''}> Show breathing circle</label>
    <button class="primary wide" data-act="startmed">Begin</button></div>
    <h3>Guided videos</h3>${MED_VIDEOS.map(v => `<article class="panel row"><span class="grow">${v.name}</span><a class="btn" href="${v.url}" target="_blank" rel="noopener">Open</a></article>`).join('')}
    <button data-act="meddone">Log a meditation done elsewhere</button>`;
}

function viewProgress() {
  const st = Store.stats(), ws = Store.weekStartOf(today());
  const weeks = [7,6,5,4,3,2,1,0].map(i => { const d = addDays(ws, -7*i), t = Store.weekTotals(d); return { d, t, mins: Object.values(t).reduce((a,x) => a+x.mins, 0) }; });
  const max = Math.max(60, ...weeks.map(w => w.mins)), cur = weeks[7].t;
  const hist = [...Store.s.logs].sort((a,b) => (b.date+(b.time||'')).localeCompare(a.date+(a.time||''))).slice(0,30);
  return `<section class="hero"><div class="row"><b class="datenum">${st.level}</b><div class="grow"><h2>Level ${st.level}</h2><p>${st.xp} XP, ${st.next-st.xp} to go</p></div></div>
      <div class="bar xp"><i style="width:${(st.xp-st.floor)/(st.next-st.floor)*100}%"></i></div></section>
    <div class="stats"><div><b>${st.streak}</b><small>Current streak</small></div><div><b>${st.best}</b><small>Best streak</small></div><div><b>${st.count}</b><small>Sessions</small></div><div><b>${st.mins}</b><small>Minutes</small></div></div>
    <div class="panel"><h3>This week's goals</h3>${goalBars(today())}<small>Cycling this week: ${cur.cycle.mins} min, ${+cur.cycle.km.toFixed(1)} km. Tennis: ${cur.tennis.mins} min.</small></div>
    <div class="panel"><h3>Active minutes, last 8 weeks</h3><div class="chart">${weeks.map(w => `<div><small>${w.mins}</small><i style="height:${w.mins/max*100}px"></i><small>${fmtDate(w.d,{day:'numeric',month:'numeric'})}</small></div>`).join('')}</div></div>
    <form class="panel" data-form="review"><h3>Weekly check-in</h3><label>What went well, what got in the way, what changes next week?<textarea name="text" rows="3">${esc(Store.s.reviews[ws]||'')}</textarea></label><button class="primary">Save check-in</button></form>
    <h3>Badges</h3><div class="badges">${st.badges.map(b => `<div class="panel badge ${b.earned?'earned':''}">${icon(b.icon)}<strong>${b.name}</strong><small>${b.desc}</small><small>${b.earned ? 'Earned' : `${b.have}/${b.need}`}</small></div>`).join('')}</div>
    <h3>History</h3>${hist.map(l => `<article class="item row" style="${tint(l.type)}">${badgeIcon(l.type)}<div class="grow"><strong>${TYPES[l.type].name}${l.status === 'skipped' ? ' (skipped)' : ''}</strong><small>${fmtDate(l.date)}, ${[l.status === 'done' ? `${l.mins} min` : l.reason, l.km ? `${l.km} km` : '', l.location, l.notes].filter(Boolean).map(esc).join(', ')}</small></div><button class="ghost" data-act="dellog" data-id="${l.id}">Delete</button></article>`).join('') || '<p class="muted">Nothing logged yet. Today is a good day to start.</p>'}`;
}

function viewSettings() {
  const S = Store.s.settings;
  const tog = (k,l) => `<label class="check"><input type="checkbox" data-change="settings.${k}" ${S[k]?'checked':''}> ${l}</label>`;
  return `<h2>Settings</h2><div class="panel"><h3>Appearance</h3><label>Theme<select data-change="settings.theme">${options([['auto','Match my device'],['light','Light'],['dark','Dark']],S.theme)}</select></label></div>
    <div class="panel"><h3>Me</h3><label>Name<input value="${esc(S.name)}" data-change="settings.name"></label><label>My commitment (shown every day)<input value="${esc(S.pledge)}" data-change="settings.pledge" placeholder="I move every day because…"></label></div>
    <div class="panel"><h2>Time and calendar</h2><div class="grid"><label>Day starts<input type="time" value="${S.dayStart}" data-change="settings.dayStart"></label><label>Day ends<input type="time" value="${S.dayEnd}" data-change="settings.dayEnd"></label>
      <label>Week starts<select data-change="settings.weekStart">${options([[1,'Monday'],[0,'Sunday'],[6,'Saturday']],S.weekStart)}</select></label><label>Clock<select data-change="settings.clock">${options([['12','12-hour'],['24','24-hour']],S.clock)}</select></label></div></div>
    <div class="panel"><h2>Weekly goals</h2><div class="goals-grid"><span></span><small>Sessions</small><small>Minutes</small>${Object.entries(Store.s.goals).filter(([k]) => !TYPES[k].block).map(([k,g]) => `<span class="name">${icon(k)} ${TYPES[k].name}</span><input type="number" min="0" value="${g.n}" data-change="goals.${k}.n" aria-label="${TYPES[k].name} sessions"><input type="number" min="0" step="5" value="${g.mins}" data-change="goals.${k}.mins" aria-label="${TYPES[k].name} minutes">`).join('')}</div></div>
    <div class="panel"><h3>Voice</h3><label>Voice<select data-change="settings.voiceName">${options([['', `Softest available${Voice.list[0] ? ` (${esc(Voice.list[0].name)})` : ''}`], ...Voice.list.map(v => [esc(v.voiceURI), esc(`${v.name}, ${v.lang}`)])], esc(S.voiceName))}</select></label>
      <label>Speed<select data-change="settings.voiceRate">${options([[.75,'Very slow'],[.86,'Calm'],[1,'Normal']],S.voiceRate)}</select></label><button data-act="hear">${icon('play')} Hear it</button>
      <p class="muted">Voices come from your phone. Download an enhanced or premium English voice in your phone's settings for the most natural sound.</p></div>
    <div class="panel"><h3>Sound and reminders</h3>${tog('sound','Soft chimes')}${tog('voice','Voice cues in workouts and guided meditation')}${tog('reminders', Native.on ? 'Remind me before sessions' : 'Notify me before sessions (only while the app is open)')}
      <label>Minutes before<input type="number" min="0" max="120" value="${S.lead}" data-change="settings.lead"></label><p class="muted">For reminders when the app is closed, use “Add to calendar” on the Planner tab.</p></div>
    ${typeof Sync !== 'undefined' ? Sync.panel() : ''}
    <div class="panel"><h2>My data</h2><p class="muted">Saved on this device${typeof Sync !== 'undefined' && Sync.meta ? ' and synced to your server' : ''}. Export a backup now and then.</p><div class="row actions"><button data-act="export">Export backup</button><label class="btn">Import backup<input type="file" accept=".json" data-change="import" hidden></label><button class="ghost danger" data-act="reset">Reset everything</button></div></div>`;
}

const VIEWS = { today: ['today','Today',viewToday], week: ['planner','Planner',viewWeek], train: ['calisthenics','Train',viewTrain], yoga: ['yoga','Yoga',viewYoga], med: ['meditation','Mind',viewMed], progress: ['progress','Progress',viewProgress], settings: ['settings','Settings',viewSettings] };
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => Store.s.settings.theme === 'dark' || (Store.s.settings.theme === 'auto' && darkQuery.matches);
function applyTheme() {
  const dark = isDark();
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').content = dark ? '#0a1529' : '#f3f7fd';
  $('#themeBtn').innerHTML = icon(dark ? 'sun' : 'moon');
  $('#themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  $('#settingsBtn').innerHTML = icon('settings');
}
darkQuery.addEventListener?.('change', () => applyTheme());
function render() {
  applyTheme();
  $('#view').className = ui.tab;
  $('#view').innerHTML = (Store.saveError ? '<div class="alert">This browser is not saving data (private window or storage full).</div>' : '') + VIEWS[ui.tab][2]();
  $('#nav').innerHTML = Object.entries(VIEWS).filter(([k]) => k !== 'settings').map(([k,[i,l]]) => `<button data-act="tab" data-v="${k}" ${ui.tab===k?'aria-current="page"':''}>${icon(i)}<span>${l}</span></button>`).join('');
}

/* ---------- dialogs ---------- */
function dialog(html, onSubmit) {
  const dlg = $('#dialog');
  dlg.innerHTML = `<form method="dialog">${html}</form>`;
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); if (onSubmit(Object.fromEntries(new FormData(e.target)), e.target) !== false) { dlg.close(); Store.save(); render(); } };
  dlg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => dlg.close());
  if (!dlg.open) dlg.showModal();
}
const buttons = (ok, extra='') => `<div class="row actions">${extra}<span class="grow"></span><button type="button" class="ghost" data-close>Cancel</button><button class="primary">${ok}</button></div>`;
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3500); }

/* Save a log and celebrate level-ups and new badges. */
function record(log) {
  const before = Store.stats(); Store.addLog(log); const after = Store.stats();
  const badge = after.badges.find((b,i) => b.earned && !before.badges[i].earned);
  toast(after.level > before.level ? `Level ${after.level} reached!` : badge ? `Badge earned: ${badge.name}` : log.status === 'done' ? `+${Math.max(0, after.xp - before.xp)} XP. Nice work.` : 'Skip recorded.');
  render();
}

function logDialog(date, x, preset = {}) {
  const type = x?.type || preset.type || 'cycle', nowT = toTime(new Date().getHours()*60 + new Date().getMinutes());
  dialog(`<h2>Log ${x ? TYPES[type].name : 'activity'}</h2><p class="muted">${fmtDate(date)}</p>
    ${x ? '' : `<label>Activity<select name="type">${options(ACTIVITIES.map(k=>[k,TYPES[k].name]),type)}</select></label>`}
    <div class="grid"><label>Start time<input type="time" name="time" value="${x?.start || nowT}" required></label><label>Duration (min)<input type="number" name="mins" min="1" max="960" value="${preset.mins || x?.mins || TYPES[type].mins}" required></label></div>
    <label>Location<input name="location" value="${esc(x?.location||'')}" list="places"></label>
    <label>Distance in km (cycling, optional)<input type="number" name="km" min="0" step="0.1"></label>
    <label>Notes<textarea name="notes" rows="2" placeholder="Route, partner, score, how it felt">${esc(preset.notes || x?.notes || '')}</textarea></label>
    <datalist id="places">${[...new Set(Store.s.logs.map(l => l.location).filter(Boolean))].map(p => `<option value="${esc(p)}">`).join('')}</datalist>${buttons('Save')}`,
    f => { record({ date, sessionId: x?.id || null, programme: x?.programme, type: x?.type || f.type, status: 'done', time: f.time, mins: +f.mins, km: +f.km || 0, location: f.location.trim(), notes: f.notes.trim() }); });
}

function sessionDialog({ date, tpl, id, time, type, challenge }) {
  const isTpl = tpl != null, S = Store.s.settings;
  const isDay = tpl === 'day', tplList = w => w === 'day' ? Store.s.defaultDay : (Store.s.template[w] ||= []);
  const x = id ? (isTpl ? tplList(tpl) : Store.plan(date)).find(s => s.id === id) : null;
  const first = type || 'cycle';
  const startAt = time || S.dayStart;
  const v = x || { type: first, start: startAt, mins: Math.min(TYPES[first].mins, toMin(S.dayEnd) - toMin(startAt)), title: '', location: '', notes: '', focus: ['full'], level: 1, challenge };
  const thisDay = isDay ? -1 : isTpl ? +tpl : weekday(date);
  const order = [0,1,2,3,4,5,6].map(i => (S.weekStart + i) % 7);
  dialog(`<h2>${x ? 'Edit' : isDay ? 'Add to default day' : 'Add to your plan'}</h2><p class="muted">${isDay ? 'Default day' : isTpl ? `Default week, ${DAYS[tpl]}` : fmtDate(date, {weekday:'long',day:'numeric',month:'long'})}</p>
    <fieldset class="types"><legend>What is it?</legend>${[['Move', false], ['Block out time', true]].map(([label, b]) => `<p>${label}</p><div class="typegrid">${Object.entries(TYPES).filter(([,t]) => !!t.block === b).map(([k,t]) => `<label class="${b ? 'blocked' : ''}" style="${tint(k)}"><input type="radio" name="type" value="${k}" ${k === v.type ? 'checked' : ''}>${icon(k)}<span>${t.name}</span></label>`).join('')}</div>`).join('')}</fieldset>
    <label>Name (optional)<input name="title" maxlength="40" value="${esc(v.title || '')}" placeholder="Dinner with friends, club tennis…"></label>
    <div class="grid"><label>Start<input type="time" name="start" value="${v.start}" required></label><label>End<input type="time" name="end" value="${endOf(v)}" required></label></div>
    ${isTpl ? '' : `<label>Date<input type="date" name="date" value="${date}" required></label>`}
    ${x || isDay ? '' : `<fieldset><legend>${isTpl ? 'Also add on' : 'Also add on, this week'}</legend><div class="repeat">${order.filter(w => w !== thisDay).map(w => `<label><input type="checkbox" name="r_${w}"><span>${DAYS[w].slice(0,3)}</span></label>`).join('')}</div></fieldset>`}
    <fieldset id="fCal"><legend>Calisthenics</legend><label>Workout<select name="kind">${options([['focus','Circuit by focus area'],['challenge','Push-up and sit-up challenge']], v.challenge ? 'challenge' : 'focus')}</select></label>
      <label id="fReps">Reps of each<input type="number" name="reps" min="10" max="300" step="10" value="${(v.challenge || S.challenge).reps}"></label><div id="fFocus">${Object.entries(FOCUS).map(([k,l]) => `<label class="check"><input type="checkbox" name="f_${k}" ${(v.focus||[]).includes(k)?'checked':''}> ${l}</label>`).join('')}<label>Level<select name="level">${options(Object.entries(LEVELS),v.level||1)}</select></label></div></fieldset>
    <label>Location<input name="location" value="${esc(v.location)}"></label><label>Notes<textarea name="notes" rows="2">${esc(v.notes)}</textarea></label>
    <p class="error" id="fErr" role="alert"></p>${buttons('Save', x ? '<button type="button" class="ghost danger" id="fDel">Delete</button>' : '')}`,
    f => {
      const start = toMin(f.start), stop = toMin(f.end);
      const fail = msg => { $('#fErr').textContent = msg; $('#fErr').scrollIntoView({ block: 'nearest' }); return false; };
      if (stop <= start) return fail('The end time needs to be after the start time.');
      if (start < toMin(S.dayStart) || stop > toMin(S.dayEnd)) return fail(`Times must fit between ${fmtTime(S.dayStart)} and ${fmtTime(S.dayEnd)}. Change the time, or your day in Settings.`);
      const item = { ...(x || {}), id: x?.id || uid(), type: f.type, title: f.title.trim(), start: f.start, mins: stop - start, location: f.location.trim(), notes: f.notes.trim() };
      if (f.type === 'calisthenics') { item.focus = Object.keys(FOCUS).filter(k => f['f_'+k]); if (!item.focus.length) item.focus = ['full']; item.level = +f.level; }
      if (f.type === 'calisthenics' && f.kind === 'challenge') item.challenge = normChallenge({ ...(x?.challenge || S.challenge), reps: f.reps }); else delete item.challenge;
      const clashes = new Set();
      const put = (arr, it) => {
        arr.filter(o => o.id !== it.id && toMin(o.start) < stop && toMin(o.start) + o.mins > start).forEach(o => clashes.add(titleOf(o)));
        const i = arr.findIndex(s => s.id === it.id); if (i >= 0) arr[i] = it; else arr.push(it);
      };
      const also = order.filter(w => f['r_'+w]);
      if (isTpl) {
        [isDay ? 'day' : +tpl, ...also].forEach((w,i) => put(tplList(w), i ? { ...item, id: uid() } : item));
      } else {
        const to = f.date || date;
        if (to !== date && x) {
          const arr = Store.editable(date), i = arr.findIndex(s => s.id === item.id); if (i >= 0) arr.splice(i,1);
          Store.s.logs.forEach(l => { if (l.date === date && l.sessionId === item.id) l.sessionId = null; });
        }
        const dates = [to, ...Store.weekDates(to).filter(d => d !== to && also.includes(weekday(d)))];
        dates.forEach((d,i) => put(Store.editable(d), i ? { ...item, id: uid() } : item));
        ui.date = to;
      }
      if (clashes.size) toast(`Saved. Heads up: it overlaps ${[...clashes].join(', ')}.`);
    });
  const dlg = $('#dialog'), cal = $('#fCal'), startEl = dlg.querySelector('[name=start]'), endEl = dlg.querySelector('[name=end]');
  const chosen = () => dlg.querySelector('[name=type]:checked').value;
  const sync = () => cal.hidden = chosen() !== 'calisthenics';
  const fit = m => endEl.value = toTime(Math.max(0, Math.min(toMin(S.dayEnd), toMin(startEl.value) + m)));
  let length = v.mins;
  dlg.querySelectorAll('[name=type]').forEach(r => r.onchange = () => { sync(); if (!x) { length = TYPES[chosen()].mins; if (startEl.value) fit(length); } });
  startEl.onchange = () => { if (startEl.value) fit(length); };
  endEl.onchange = () => { if (startEl.value && endEl.value) length = Math.max(1, toMin(endEl.value) - toMin(startEl.value)); };
  const kind = dlg.querySelector('[name=kind]'), reps = dlg.querySelector('[name=reps]');
  const syncKind = retime => {
    const on = kind.value === 'challenge'; $('#fReps').hidden = !on; $('#fFocus').hidden = on;
    if (retime && chosen() === 'calisthenics' && startEl.value) { length = on ? Math.ceil(challengeSecs({ ...(x?.challenge || S.challenge), reps: reps.value }) / 60) : TYPES.calisthenics.mins; fit(length); }
  };
  kind.onchange = () => syncKind(true); reps.oninput = () => syncKind(true); syncKind(!x && v.challenge);
  sync();
  if ($('#fDel')) $('#fDel').onclick = () => { if (!confirm('Delete this from your week?')) return; const a = isTpl ? tplList(tpl) : Store.editable(date); a.splice(a.findIndex(s => s.id === id), 1); dlg.close(); Store.save(); render(); };
}

/* Tapping a block in the planner: show what you can do with it. */
function blockSheet(date, id) {
  const x = Store.plan(date).find(s => s.id === id), dlg = $('#dialog');
  dlg.innerHTML = `<p class="muted">${fmtDate(date, {weekday:'long',day:'numeric',month:'long'})}</p>${sessionCard(date, x)}<div class="row actions"><span class="grow"></span><button type="button" data-close>Close</button></div>`;
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  // The document handler runs the action; close first so a follow-up dialog can open cleanly.
  dlg.querySelectorAll('[data-act]').forEach(b => b.onclick = () => dlg.close());
  dlg.showModal();
}

function startWorkout(steps, session, label) {
  Player.workout(steps, { onFinish: r => {
    const date = today(), open = Store.openSession(date, 'calisthenics', session?.id);
    // A workout ended early is logged as an extra, so the planned session stays open.
    record({ date, sessionId: r.complete && open ? open.id : null, programme: r.complete ? open?.programme : undefined, type: 'calisthenics', status: 'done', mins: r.mins, time: toTime(new Date().getHours()*60 + new Date().getMinutes()), notes: `${label}: ${r.done}/${r.total} exercises`, location: '' });
  }});
}
function startChallenge(c, session) {
  Player.workout(buildChallenge(c), { onFinish: r => {
    const date = today(), open = Store.openSession(date, 'calisthenics', session?.id), full = r.done === r.total;
    // The planned session is only ticked off when every set is done.
    record({ date, sessionId: full && open ? open.id : null, type: 'calisthenics', status: 'done', mins: r.mins, time: toTime(new Date().getHours()*60 + new Date().getMinutes()), notes: `Challenge: ${(r.reps.pushup || 0) + (r.reps.kneepush || 0)} push-ups, ${r.reps.situp || 0} sit-ups`, location: '' });
  }});
}
function startMeditation(opts, session) {
  Player.meditate(opts, r => {
    const date = today(), open = Store.openSession(date, 'meditation', session?.id);
    record({ date, sessionId: r.complete && open ? open.id : null, type: 'meditation', status: 'done', mins: r.mins, time: toTime(new Date().getHours()*60 + new Date().getMinutes()), notes: opts.mode === 'guided' ? SCRIPTS[opts.script].name : 'Silent', location: '' });
  });
}
async function download(name, text, type) {
  const fs = Native.plugin('Filesystem'), share = Native.plugin('Share');
  if (fs && share) {
    try { const { uri } = await fs.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }); await share.share({ title: name, files: [uri] }); }
    catch (e) { toast('The file was not shared.'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/* In the phone app, reminders are scheduled with the phone so they arrive when GlowUp is closed. */
let reminderTimer, reminderSig = '';
Store.onSave = () => {
  const ln = Native.plugin('LocalNotifications'); if (!ln) return;
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(async () => {
    try {
      const S = Store.s.settings, list = [];
      for (let i = 0; S.reminders && i < 14 && list.length < 60; i++) {
        const date = addDays(today(), i);
        Store.plan(date).filter(x => !isBlock(x) && !Store.logFor(date, x.id)).forEach(x => {
          const at = parse(date); at.setHours(0, toMin(x.start) - S.lead, 0, 0);
          if (at > new Date() && list.length < 60) list.push({ id: list.length + 1, title: `${titleOf(x)} at ${fmtTime(x.start)}`, body: 'Time to glow up.', schedule: { at, allowWhileIdle: true } });
        });
      }
      const sig = JSON.stringify(list); if (sig === reminderSig) return;
      const pending = (await ln.getPending()).notifications;
      if (pending.length) await ln.cancel({ notifications: pending.map(n => ({ id: n.id })) });
      if (list.length && (await ln.requestPermissions()).display === 'granted') await ln.schedule({ notifications: list });
      reminderSig = sig;
    } catch (e) { console.warn('Reminders not scheduled', e); }
  }, 800);
};
const findSession = d => Store.plan(d.date).find(s => s.id === d.id);

/* ---------- actions ---------- */
const actions = {
  tab: d => { ui.tab = d.v; if (d.v === 'today') { ui.date = today(); ui.dayMode = 'day'; } scrollTo(0,0); },
  goto: d => { ui.date = d.date; ui.tab = 'today'; ui.dayMode = 'day'; scrollTo(0,0); },
  shift: d => ui.date = addDays(ui.date, +d.v),
  add: d => sessionDialog({ date: d.date, tpl: d.tpl, time: d.time }),
  newblock: () => { const date = Store.weekDates(ui.date).includes(today()) ? today() : Store.weekStartOf(ui.date);
    sessionDialog(ui.weekMode === 'default' ? { tpl: Store.s.settings.weekStart, time: '09:00' } : { date, time: '09:00' }); },
  block: d => d.tpl != null ? sessionDialog({ tpl: d.tpl, id: d.id }) : blockSheet(d.date, d.id),
  span: d => ui.span = +d.v,
  pick: d => ui.date = d.date,
  thisweek: () => ui.date = today(),
  theme: () => Store.s.settings.theme = isDark() ? 'light' : 'dark',
  edit: d => sessionDialog({ date: d.date, tpl: d.tpl, id: d.id }),
  log: d => logDialog(d.date, findSession(d)),
  adhoc: d => logDialog(d.date),
  skip: d => { const x = findSession(d); dialog(`<h2>Skipping ${TYPES[x.type].name}?</h2><p class="muted">Own it: write why. A skip breaks your streak. To move it instead, cancel and use Edit.</p><label>Reason<input name="reason" required minlength="3"></label>${buttons('Record skip')}`,
    f => { record({ date: d.date, sessionId: x.id, type: x.type, status: 'skipped', mins: 0, time: x.start, reason: f.reason.trim() }); }); },
  unlog: d => { Store.s.logs = Store.s.logs.filter(l => !(l.date === d.date && l.sessionId === d.id)); },
  dellog: d => { if (confirm('Delete this log entry?')) Store.s.logs = Store.s.logs.filter(l => l.id !== d.id); },
  go: d => { const x = findSession(d);
    if (x.challenge) return startChallenge(x.challenge, x);
    if (x.type === 'calisthenics') startWorkout(buildWorkout({ focus: x.focus, mins: x.mins, level: x.level, lowImpact: x.lowImpact, week: x.week, seed: x.seed || x.id + d.date }), x, (x.focus||['full']).map(f => FOCUS[f]).join(' + '));
    if (x.type === 'meditation') { ui.med.mins = x.mins; ui.tab = 'med'; }
    if (x.type === 'yoga') ui.tab = 'yoga'; },
  weekmode: d => ui.weekMode = d.v,
  applydefault: () => {
    const tpl = ui.weekMode === 'default', dates = Store.weekDates(tpl ? today() : ui.date).filter(x => x >= today());
    if (!dates.length) return toast('Past weeks are locked to what you planned.');
    if (!confirm('Replace the plan for today onwards in this week with your default week? Logged sessions are kept.')) return;
    dates.forEach(date => { const kept = Store.plan(date).filter(x => Store.logFor(date, x.id)), ids = new Set(kept.map(x => x.id));
      Store.s.days[date] = [...kept, ...Store.fromTemplate(date).filter(x => !ids.has(x.id) && !kept.some(k => k.type === x.type && k.start === x.start))]; });
    toast('Default week applied.');
  },
  savedefault: () => { if (!confirm('Make this week your new default week?')) return;
    Store.weekDates(ui.date).forEach(date => Store.s.template[weekday(date)] = Store.plan(date).filter(x => !x.programme).map(x => ({ ...x }))); toast('Saved as your default week.'); },
  ics: () => {
    const clean = s => String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g,'');
    const events = Store.weekDates(ui.date).flatMap(date => Store.plan(date).map(x => {
      const at = m => date.replace(/-/g,'') + 'T' + toTime(m).replace(':','') + '00';
      return ['BEGIN:VEVENT',`UID:${x.id}-${date}@glowup`,`DTSTAMP:${stamp}`,`DTSTART:${at(toMin(x.start))}`,`DTEND:${at(Math.min(1439, toMin(x.start)+x.mins))}`,`SUMMARY:${clean(titleOf(x))}`,`LOCATION:${clean(x.location||'')}`,`DESCRIPTION:${clean(x.notes||'')}`,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Coming up',`TRIGGER:-PT${+Store.s.settings.lead||0}M`,'END:VALARM','END:VEVENT'].join('\r\n'); }));
    if (!events.length) return toast('No sessions this week.');
    download(`glowup-week-${Store.weekStartOf(ui.date)}.ics`, ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//GlowUp//EN',...events,'END:VCALENDAR'].join('\r\n'), 'text/calendar');
  },
  focus: d => { const f = ui.build.focus; ui.build.focus = f.includes(d.v) ? f.filter(x => x !== d.v) : [...f.filter(x => x !== 'full' && d.v !== 'full'), d.v]; if (!ui.build.focus.length) ui.build.focus = ['full']; ui.build.open = null; },
  shuffle: () => { ui.build.shuffle++; ui.build.open = null; },
  detail: d => ui.build.open = ui.build.open === +d.v ? null : +d.v,
  startopt: d => { const w = currentWorkouts()[+d.v]; startWorkout(w.steps, null, ui.build.focus.map(f => FOCUS[f]).join(' + ')); },
  howto: d => { const e = EXERCISES.find(x => x.id === d.v);
    dialog(`<h2>${e.name}</h2><p class="muted">${LEVELS[e.level]}, ${e.kind === 'reps' ? `${e.amount}+ reps${e.side?' each side':''}` : '30–60 seconds'}</p>${Figure.html(e.anim)}<ol>${e.steps.map(s => `<li>${s}</li>`).join('')}</ol>
      <a href="https://www.youtube.com/results?search_query=${encodeURIComponent('how to do ' + e.name + ' proper form')}" target="_blank" rel="noopener">Watch video demos</a>
      <div class="row actions"><button type="button" data-timer="30">30s timer</button><button type="button" data-timer="60">60s timer</button><span class="grow"></span><button type="button" class="primary" data-close>Close</button></div>`, () => false);
    $('#dialog').querySelectorAll('[data-timer]').forEach(b => b.onclick = () => { Sound.unlock(); $('#dialog').close(); Player.workout([{ id: e.id, phase: 'Practice', secs: +b.dataset.timer, rest: 5, target: null }], { onFinish: () => toast('Timer finished.') }); });
  },
  progday: d => { const w = +d.v, a = ui.prog.days; ui.prog.days = a.includes(w) ? a.filter(x => x !== w) : [...a, w]; },
  makeprog: () => {
    const b = ui.build, p = ui.prog, S = Store.s.settings;
    if (!p.days.length) return toast('Pick at least one training day.');
    if (toMin(p.time) < toMin(S.dayStart) || toMin(p.time) + +b.mins > toMin(S.dayEnd)) return toast(`Choose a time that fits ${fmtTime(S.dayStart)} to ${fmtTime(S.dayEnd)}.`);
    const id = uid(), dates = [], sessions = {};
    for (let i = 0; i < p.weeks*7; i++) {
      const date = addDays(today(), i); if (!p.days.includes(weekday(date))) continue;
      const item = { id: uid(), type: 'calisthenics', start: p.time, mins: +b.mins, location: '', notes: '', focus: [...b.focus], level: +b.level, lowImpact: b.lowImpact, programme: id, week: Math.floor(i/7), seed: `${id}-${dates.length}` };
      sessions[date] = item; dates.push(date);
      // Days already locked in or hand-edited need the workout added directly, replacing an unlogged one.
      if (Store.s.days[date]) Store.s.days[date] = [...Store.s.days[date].filter(x => x.type !== 'calisthenics' || Store.logFor(date, x.id)), { ...item }];
    }
    Store.s.programmes.push({ id, name: `${p.weeks}-week ${b.focus.map(f => FOCUS[f]).join(' + ')}`, dates, sessions });
    toast(`Added ${dates.length} workouts to your plan.`);
  },
  delprog: d => { if (!confirm('Remove this programme and its upcoming unlogged workouts?')) return;
    Object.entries(Store.s.days).forEach(([date, arr]) => { if (date >= today()) Store.s.days[date] = arr.filter(x => x.programme !== d.id || Store.logFor(date, x.id)); });
    Store.s.programmes = Store.s.programmes.filter(g => g.id !== d.id); },
  yogatag: d => ui.yogaTag = d.v,
  daymode: d => ui.dayMode = d.v,
  traintab: d => { ui.trainTab = d.v; scrollTo(0,0); },
  applyday: d => { const w = +d.v, a = ui.applyDays; ui.applyDays = a.includes(w) ? a.filter(x => x !== w) : [...a, w]; },
  saveday: () => {
    const list = Store.plan(ui.date).filter(x => !x.programme);
    if (!list.length) return toast('Add something to this day first.');
    if (Store.s.defaultDay.length && !confirm('Replace your default day with this day?')) return;
    Store.s.defaultDay = list.map(x => ({ ...x, id: uid() })); toast('Saved as your default day.');
  },
  useday: () => {
    if (!Store.s.defaultDay.length) { ui.dayMode = 'default'; return toast('Set up your default day first.'); }
    if (!confirm('Replace this day with your default day? Logged sessions and programme workouts are kept.')) return;
    const date = ui.date, kept = Store.plan(date).filter(x => x.programme || Store.logFor(date, x.id));
    const fresh = Store.s.defaultDay.filter(x => !kept.some(k => k.type === x.type && k.start === x.start)).map(x => ({ ...x, id: uid() }));
    Store.s.days[date] = [...kept, ...fresh]; toast('Default day applied.');
  },
  dayto: () => {
    if (!Store.s.defaultDay.length) return toast('Add something to your default day first.');
    if (!ui.applyDays.length) return toast('Pick at least one day.');
    const names = ui.applyDays.map(w => DAYS[w]).join(', ');
    if (!confirm(`Replace ${names} in your default week with your default day? It applies from tomorrow.`)) return;
    ui.applyDays.forEach(w => Store.s.template[w] = Store.s.defaultDay.map(x => ({ ...x, id: uid() }))); toast('Default week updated.');
  },
  watch: d => Player.video(d.id, d.v, () => actions.yogadone(d)),
  reps: d => { const c = Store.s.settings.challenge; Store.s.settings.challenge = normChallenge({ ...c, reps: c.reps + +d.v }); },
  repset: d => Store.s.settings.challenge.reps = +d.v,
  startchallenge: () => startChallenge(Store.s.settings.challenge),
  planchallenge: () => sessionDialog({ date: today(), time: '06:00', type: 'calisthenics', challenge: { ...Store.s.settings.challenge } }),
  hear: () => Sound.say('Hello. Take a slow breath in, and let it go. You are doing really well.', true),
  yogadone: d => { const date = today(); logDialog(date, Store.openSession(date, 'yoga') || null, { type: 'yoga', notes: d.v, mins: +d.mins }); },
  delfav: d => Store.s.favourites = Store.s.favourites.filter(f => f.id !== d.id),
  medmode: d => ui.med.mode = d.v,
  medmins: d => ui.med.mins = +d.v,
  startmed: () => startMeditation({ ...ui.med, interval: +ui.med.interval }),
  meddone: () => { const date = today(); logDialog(date, Store.openSession(date, 'meditation') || null, { type: 'meditation' }); },
  export: () => download(`glowup-backup-${today()}.json`, JSON.stringify(Store.s, null, 2), 'application/json'),
  reset: () => { if (confirm('Erase all plans, logs and settings on this device? This turns sync off here and leaves the synced copy alone. This cannot be undone.')) { if (typeof Sync !== 'undefined') Sync.off(); Store.s = fresh(); Store.freeze(); toast('Reset complete.'); } }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act; actions[a]?.(b.dataset);
  Store.save(); if (!['howto'].includes(a)) render();
});

/* Checks saved data from a backup file or the server, keeping only well-formed entries. Throws if it is not GlowUp data. */
function cleanState(d) {
  const base = fresh();
  if (d.version !== 1 || !Array.isArray(d.logs) || !d.template || !d.days) throw 0;
  // Keep only well-formed entries so a damaged file cannot break the app.
  const okS = x => x && /^[\w-]+$/.test(x.id) && TYPES[x.type] && /^\d\d:\d\d$/.test(x.start) && Number.isFinite(x.mins);
  d.defaultDay = Array.isArray(d.defaultDay) ? d.defaultDay.filter(okS) : [];
  for (const map of [d.template, d.days]) for (const k in map) map[k] = (map[k] || []).filter(okS);
  d.logs = d.logs.filter(l => l && TYPES[l.type] && /^\d{4}-\d\d-\d\d$/.test(l.date) && /^[\w-]+$/.test(l.id)).map(l => ({ ...l, mins: +l.mins || 0, km: +l.km || 0 }));
  const okId = x => x && /^[\w-]+$/.test(x.id);
  d.favourites = (d.favourites || []).filter(okId);
  d.programmes = (d.programmes || []).filter(g => okId(g) && Array.isArray(g.dates) && g.dates.every(x => /^\d{4}-\d\d-\d\d$/.test(x)));
  d.programmes.forEach(g => { for (const k in g.sessions || {}) if (!okS(g.sessions[k])) delete g.sessions[k]; });
  const set = { ...base.settings, ...d.settings }; if (!['auto','light','dark'].includes(set.theme)) set.theme = 'auto';
  for (const k of ['dayStart','dayEnd']) if (!/^\d\d:\d\d$/.test(set[k])) set[k] = base.settings[k];
  set.weekStart = [0,1,6].includes(+set.weekStart) ? +set.weekStart : 1; set.lead = Math.max(0, +set.lead || 0); d.settings = set;
  for (const k in base.goals) base.goals[k] = { n: +(d.goals?.[k]?.n ?? base.goals[k].n) || 0, mins: +(d.goals?.[k]?.mins ?? base.goals[k].mins) || 0 };
  d.goals = base.goals;
  d.settings.challenge = normChallenge(d.settings.challenge); d.settings.voiceName = String(d.settings.voiceName || ''); d.settings.voiceRate = +d.settings.voiceRate || .86;
  for (const x of [...Object.values(d.template), ...Object.values(d.days), ...d.programmes.map(g => Object.values(g.sessions || {})), d.defaultDay].flat()) if (x.challenge) x.challenge = normChallenge(x.challenge);
  return { ...base, ...d };
}

document.addEventListener('change', e => {
  const el = e.target, key = el.dataset.change; if (!key) return;
  if (key === 'import') {
    el.files[0]?.text().then(t => {
      try {
        const d = cleanState(JSON.parse(t));
        if (!confirm('Replace everything on this device with the backup?')) return;
        Store.s = d;
        Store.freeze(); Store.save(); render(); toast('Backup imported.');
      } catch (err) { toast('That file is not a GlowUp backup.'); }
    });
    return;
  }
  let val = el.type === 'checkbox' ? el.checked : el.value;
  if (key === 'date') { if (val) ui.date = val; return render(); }
  const path = key.split('.'), last = path.pop(), root = ['settings','goals'].includes(path[0]) ? Store.s : ui;
  const obj = path.reduce((o,k) => o[k], root);
  if (el.type === 'number' || ['mins','level','weeks','weekStart','interval','perSet','rest','pace','voiceRate'].includes(last)) val = Math.max(0, +val || 0);
  if (el.type === 'time' && !val) return render();
  if (last === 'dayStart' && val >= Store.s.settings.dayEnd || last === 'dayEnd' && val <= Store.s.settings.dayStart) { toast('The day must start before it ends.'); return render(); }
  obj[last] = val;
  if (path[0] === 'build') ui.build.open = null;
  if (last === 'reminders' && val && !Native.on) {
    if (!('Notification' in window)) { obj[last] = false; toast('Notifications are not supported here.'); }
    else Notification.requestPermission().then(p => { if (p !== 'granted') { obj[last] = false; Store.save(); render(); toast('Notifications were not allowed.'); } });
  }
  Store.save(); render();
});

document.addEventListener('submit', e => {
  const kind = e.target.dataset.form; if (!kind) return;
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
  if (kind === 'fav') { if (!/^https?:\/\//i.test(f.url)) return toast('Use a link starting with https://'); Store.s.favourites.push({ id: uid(), name: f.name.trim(), url: f.url.trim(), mins: +f.mins || 20 }); toast('Saved.'); }
  if (kind === 'review') { Store.s.reviews[Store.weekStartOf(today())] = f.text; toast('Check-in saved.'); }
  Store.save(); render();
});

const reminded = new Set();
let shownDay = today();
setInterval(() => {
  if (today() !== shownDay) { if (ui.date === shownDay) ui.date = today(); shownDay = today(); Store.freeze(); Store.save(); render(); }
  const S = Store.s.settings;
  if (!S.reminders || !('Notification' in window) || Notification.permission !== 'granted' || Native.on) return;
  const now = new Date(), m = now.getHours()*60 + now.getMinutes();
  Store.plan(today()).forEach(x => { const diff = toMin(x.start) - m, k = today() + x.id;
    if (!isBlock(x) && diff >= 0 && diff <= S.lead && !reminded.has(k) && !Store.logFor(today(), x.id)) { reminded.add(k);
      const title = `${TYPES[x.type].name} at ${fmtTime(x.start)}`;
      navigator.serviceWorker?.getRegistration().then(r => r ? r.showNotification(title, { body: 'Time to move.' }) : new Notification(title)).catch(() => {}); } });
}, 30000);

Store.load(); render();
if (!Native.on && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
