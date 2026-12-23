import { createEngine, dayInfo, fold, gpx, track } from './engine.js';
import { LANGS, T } from './i18n.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get() { try { return JSON.parse(localStorage.getItem('sts') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('sts', JSON.stringify(v)); } catch { /* geen opslag */ } } };
const pad = (n) => String(n).padStart(2, '0');
const saved = store.get();
const FIRST = '2026-12-19', LAST = '2027-09-30', FULL = [0, -15, 640, 560];

function nextSaturday() {
  const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return iso < FIRST ? '2026-12-26' : iso > LAST ? LAST : iso;
}
const NOF = { km: [], cl: [], prov: [], max: 0, chg: 9, light: false, soft: false, green: false };
const S = Object.assign({ lang: LANGS.find((l) => (navigator.language || '').startsWith(l)) || 'nl', t0: '08:00', t1: '18:30', speed: 4.5, pause: 30, sort: 'train' }, NOF, saved.s, { date: nextSaturday() });
if (!LANGS.includes(S.lang)) S.lang = 'nl';
let D, W, M, engine, o, d, raw = [], res = [], sel = null, hot = null, app = null, all = false, view = 'list', vb = FULL.slice(), downloads = null, busy = 0;

const t = (k, ...a) => { const v = T[S.lang][k]; return typeof v === 'string' ? v.replace(/\{(\d)\}/g, (_, i) => a[i]) : v; };
const li = () => LANGS.indexOf(S.lang);
const nm = (i) => D.names[i][li()];
const pl = (p) => (typeof p === 'string' ? p : p[li()]);
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const hm = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const dur = (m) => (m < 60 ? `${m} ${t('min')}` : `${Math.floor(m / 60)} ${t('h')}${m % 60 ? ` ${pad(m % 60)}` : ''}`);
const num = (n) => n.toLocaleString(S.lang === 'nl' ? 'nl-BE' : S.lang === 'fr' ? 'fr-BE' : 'en-GB');
const ARROW = '<svg viewBox="0 0 22 12" fill="none" stroke="#ff6b4a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h17M14 2l5 4-5 4"/></svg>';

const save = () => { const { date, ...s } = S; store.set({ s, o: o === undefined ? saved.o : D.names[o][0], d: d === undefined ? saved.d : D.names[d][0] }); };

// ---------- vaste teksten ----------
function texts() {
  document.documentElement.lang = S.lang; document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  $('langs').setAttribute('aria-label', t('lang'));
  $('langs').innerHTML = LANGS.map((l) => `<button type="button" lang="${l}" aria-label="${{ nl: 'Nederlands', fr: 'Français', en: 'English' }[l]}" aria-pressed="${l === S.lang}" data-l="${l}">${l.toUpperCase()}</button>`).join('');
  $('about').innerHTML = t('about').map((p) => `<p>${esc(p)}</p>`).join('');
  $('map').setAttribute('aria-label', t('mapA'));
  $('zoom').innerHTML = [['in', 'zin', 'M12 4v16M4 12h16'], ['out', 'zout', 'M4 12h16'], ['all', 'zall', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5']].map(([k, l, p]) => `<button type="button" data-z="${k}" aria-label="${esc(t(l))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg></button>`).join('');
}

// ---------- stationskiezer ----------
// "gent st" vindt ook Gent-Sint-Pieters
const words = (k, q) => { const w = k.split(' '); return q.split(' ').every((p) => w.some((x) => x.startsWith(p) || (/^ste?$/.test(p) && /^(sint|sainte?)$/.test(x)))); };
function combo(id, get, set) {
  const inp = $(id), list = $(id + '-l'); let opts = [], cur = -1;
  const close = () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
  const show = (all) => {
    const q = all ? '' : fold(inp.value);
    opts = D.names.map((n, i) => { const ks = [...n, ...D.alias[i]].map(fold); const s = !q ? 1 : ks.some((k) => k.startsWith(q)) ? 0 : ks.some((k) => k.includes(' ' + q)) ? 1 : ks.some((k) => k.includes(q)) ? 2 : ks.some((k) => words(k, q)) ? 3 : 9; return [s, i]; })
      .filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || nm(a[1]).localeCompare(nm(b[1]), S.lang)).slice(0, q ? 12 : 600).map((x) => x[1]);
    cur = q && opts.length ? 0 : opts.indexOf(get());
    list.innerHTML = opts.length ? opts.map((i, k) => `<li role="option" id="${id}-${k}" data-k="${k}" aria-selected="${k === cur}">${esc(nm(i))}</li>`).join('') : `<li class="no">${esc(t('noStation'))}</li>`;
    list.hidden = false; inp.setAttribute('aria-expanded', 'true'); mark();
  };
  const mark = () => { [...list.children].forEach((e, k) => e.setAttribute('aria-selected', k === cur)); const e = list.children[cur]; if (e && opts.length) { inp.setAttribute('aria-activedescendant', e.id); list.scrollTop = e.offsetTop - 120; } };
  const pick = (k) => { if (opts[k] === undefined) return; set(opts[k]); inp.value = nm(opts[k]); inp.removeAttribute('aria-invalid'); close(); };
  inp.addEventListener('focus', () => { inp.select(); });
  inp.addEventListener('click', () => { if (list.hidden) { inp.select(); show(true); } });
  inp.addEventListener('input', () => show(false));
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) show(true); else { cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % (opts.length || 1); mark(); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (!list.hidden) pick(cur); }
    else if (e.key === 'Escape') { inp.value = nm(get()); close(); }
  });
  inp.addEventListener('blur', () => {
    close(); const i = engine.find(inp.value);
    if (i >= 0) { if (i !== get()) set(i); inp.value = nm(i); inp.removeAttribute('aria-invalid'); } else { inp.setAttribute('aria-invalid', 'true'); service(); }
  });
  list.addEventListener('pointerdown', (e) => { e.preventDefault(); });
  list.addEventListener('click', (e) => { const l = e.target.closest('[data-k]'); if (l) pick(+l.dataset.k); });
}

// ---------- zoeken ----------
function service() {
  const y = dayInfo(S.date), bad = $('o').getAttribute('aria-invalid') || $('d').getAttribute('aria-invalid'), late = mins(S.t1) <= mins(S.t0);
  $('service').className = 'service' + (bad || late ? ' bad' : '');
  $('service').textContent = bad ? t('pickStation') : late ? t('badTime') : `${y.hol >= 0 ? t('hol', t('hols')[y.hol]) + ' ' + t('sun', hm(y.sun)).replace(/^./, (c) => c.toUpperCase()) : `${t('days')[y.wd]}${S.lang === 'fr' ? '\u00a0' : ''}: ${t('svc')[y.type]}, ${t('sun', hm(y.sun))}`}.`;
}
function search() {
  const y = dayInfo(S.date);
  raw = engine.search({ day: y.type, o, d, t0: mins(S.t0), t1: mins(S.t1), speed: S.speed, pause: S.pause });
  apply();
}
const KM = [(k) => k < 12, (k) => k >= 12 && k < 18, (k) => k >= 18 && k <= 23, (k) => k > 23];
const upOf = (x) => (x.rev ? x.w.down : x.w.up), CL = [(u) => u < 100, (u) => u >= 100 && u < 300, (u) => u >= 300];
const SORT = { train: (a, b) => a.train - b.train, short: (a, b) => a.w.km - b.w.km, long: (a, b) => b.w.km - a.w.km, green: (a, b) => b.w.green - a.w.green, home: (a, b) => a.home - b.home };
function apply() {
  const sun = dayInfo(S.date).sun;
  res = raw.filter((x) => (!S.km.length || S.km.some((i) => KM[i](x.w.km))) && (!S.cl.length || S.cl.some((i) => CL[i](upOf(x)))) && (!S.prov.length || S.prov.includes(x.w.p)) && (!S.max || x.train <= S.max) && x.chg <= S.chg && (!S.light || x.e <= sun) && (!S.soft || x.w.soft >= 60) && (!S.green || x.w.green >= 60)).sort(SORT[S.sort]);
  if (sel !== null && !res.some((x) => x.id === sel)) { sel = null; vb = FULL.slice(); }
  save(); service(); filters(); draw(); map();
}
const later = () => { clearTimeout(busy); busy = setTimeout(search, 60); };

// ---------- filters ----------
const active = () => (S.km.length > 0) + (S.cl.length > 0) + (S.prov.length > 0) + (S.max > 0) + (S.chg < 9) + S.light + S.soft + S.green;
function filters() {
  const n = active(), chips = (k, l) => `<div class="chips">${l.map(([v, x]) => `<button type="button" class="chip" id="f-${k}-${esc(String(v)).replace(/\W/g, '')}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${S[k].includes(v)}">${esc(x)}</button>`).join('')}</div>`;
  const field = (l, h) => `<fieldset><legend>${esc(t(l))}</legend>${h}</fieldset>`;
  const pick = (k, l, op) => `<div><label class="l" for="f-${k}">${esc(t(l))}</label><select id="f-${k}" data-s="${k}">${op.map(([v, x]) => `<option value="${v}"${S[k] === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
  const flag = (k) => `<button type="button" class="chip" id="f-${k}" data-b="${k}" aria-pressed="${S[k]}">${esc(t(k))}</button>`;
  const id = document.activeElement && document.activeElement.id;
  $('filters').innerHTML = field('dist', chips('km', t('km').map((x, i) => [i, x]))) + field('climb', chips('cl', t('cl').map((x, i) => [i, x])))
    + pick('max', 'train', [[0, t('any')], ...[60, 120, 180, 240].map((m) => [m, t('upto', dur(m))])]) + pick('chg', 'chg', [[9, t('any')], [0, t('c0')], [1, t('c1')], [2, t('c2')]])
    + pick('speed', 'pace', [3.8, 4.5, 5.2].map((v, i) => [v, t('paces')[i]])) + pick('pause', 'pause', [[0, t('none')], ...[30, 60, 90].map((m) => [m, dur(m)])])
    + `<div class="chips">${flag('light')}${flag('soft')}${flag('green')}</div>`
    + field('region', chips('prov', Object.entries(t('prov')))) + (n ? `<button type="button" class="link" id="f-reset">${esc(t('reset'))}</button>` : '');
  if (id && id.startsWith('f-') && $(id)) $(id).focus();
  const open = $('filters').classList.contains('show');
  $('ftog').textContent = open ? t('hideF') : t('filters') + (n ? ` (${t('nact', n)})` : ''); $('ftog').setAttribute('aria-expanded', open);
  $('views').setAttribute('aria-label', t('view'));
  $('views').innerHTML = ['list', 'map'].map((v) => `<button type="button" class="chip" id="v-${v}" data-v="${v}" aria-pressed="${view === v}">${esc(t(v))}</button>`).join('');
  $('sort').innerHTML = Object.entries(t('sorts')).map(([k, x]) => `<option value="${k}"${S.sort === k ? ' selected' : ''}>${esc(x)}</option>`).join('');
  $('cols').dataset.v = view;
}

// ---------- lijst ----------
const span = () => [mins(S.t0), Math.max(1, mins(S.t1) - mins(S.t0))];
const pc = (m) => { const [a, s] = span(); return (Math.max(0, Math.min(1, (m - a) / s)) * 100).toFixed(2) + '%'; };
const wide = (a, b) => ((b - a) / span()[1] * 100).toFixed(2) + '%';
const chgT = (j) => (!j.legs.length ? t('noTrain') : `${dur(j.arr - j.dep)} (${j.legs.length === 1 ? t('direct') : j.legs.length === 2 ? t('change1') : t('changes', j.legs.length - 1)})`);
const via = (x) => { const v = [...new Set(x.w.via.map(pl))]; return x.rev ? v.reverse() : v; };

function bar(x, sun) {
  const [a, s] = span(), step = s > 660 ? 180 : 120, ticks = [];
  for (let m = Math.ceil(a / 60) * 60; m <= a + s; m += step) { const f = (m - a) / s; if (f > 0.03 && f < 0.97) ticks.push(`<em style="left:${pc(m)}">${Math.floor(m / 60)}${S.lang === 'nl' ? 'u' : S.lang === 'fr' ? ' h' : ':00'}</em>`); }
  return `<span class="time" aria-hidden="true"><span class="line"></span>${sun < a + s ? `<span class="night" style="left:${pc(sun)}"></span>` : ''}${[...x.go.legs, ...x.back.legs].map((l) => `<span class="tr" style="left:${pc(l.dep)};width:${wide(l.dep, l.arr)}"></span>`).join('')}<span class="wa" style="left:${pc(x.s)};width:${wide(x.s, x.e)}"></span>${ticks.join('')}</span>`;
}
function steps(x, sun) {
  const it = [], leg = (l) => it.push(['#ff6b4a', hm(l.dep), t('leg', l.cat, nm(l.from), nm(l.to)), esc(t('legArr', hm(l.arr), dur(l.arr - l.dep)))]);
  x.go.legs.forEach(leg); const v = via(x);
  it.push(['#43b973', hm(x.s), t('walkStep', num(x.w.km)), (v.length ? esc(t('walkVia', v.join(', '))) + ' ' : '') + esc(t('done', hm(x.e)) + (S.pause ? t('withPause', dur(S.pause)) : '') + '.') + (x.e > sun ? ` <span class="warnsun">${esc(t('sunWarn', hm(sun)))}</span>` : '')]);
  x.back.legs.forEach(leg); const left = mins(S.t1) - x.home;
  it.push(['#1e2a5a', hm(x.home), t('homeStep', nm(d)), esc(left > 0 ? t('spare', dur(left)) : t('onTime'))]);
  return `<ol class="steps">${it.map((q) => `<li><b>${q[1]}</b><i style="--c:${q[0]}"></i><div><b>${esc(q[2])}</b>${q[3]}</div></li>`).join('')}</ol>`;
}
function profile(x) {
  const p = x.rev ? x.w.prof.slice().reverse() : x.w.prof, lo = Math.min(...p), hi = Math.max(...p), r = Math.max(60, hi - lo), pts = p.map((v, i) => `${(i / (p.length - 1) * 300).toFixed(1)} ${(78 - (v - lo) / r * 62).toFixed(1)}`);
  return `<h4>${esc(t('prof'))}</h4><svg class="prof" viewBox="0 0 300 92" preserveAspectRatio="none" role="img" aria-label="${esc(t('profA', lo, hi))}"><path d="M0 92L${pts.join('L')}L300 92Z" fill="#7bd67f"/><path d="M${pts.join('L')}" fill="none" stroke="#1d8a57" stroke-width="3" vector-effect="non-scaling-stroke"/></svg><p class="cap"><span>0 km</span><span>${lo} m, ${hi} m</span><span>${num(x.w.km)} km</span></p>`;
}
const LINK = { RouteYou: 'https://www.routeyou.com', komoot: 'https://www.komoot.com/upload', Wikiloc: 'https://www.wikiloc.com/wikiloc/upload.do' };
function detail(x, sun) {
  const how = t('how'), k = Object.keys(how), cur = app === null ? null : k[app];
  return `<div class="body"><div><h4>${esc(t('day'))}</h4>${steps(x, sun)}</div><div>${profile(x)}<h4>${esc(t('take'))}</h4>
<button type="button" class="big" id="dl"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2v11M5 9l5 5 5-5M3 18h14"/></svg>${esc(t('dl'))}</button><p class="said" id="said" role="status"></p>
<p class="where" id="wh">${esc(t('where'))}</p><div class="chips" role="group" aria-labelledby="wh">${k.map((n, i) => `<button type="button" class="chip" id="a-${i}" data-app="${i}" aria-pressed="${app === i}">${esc(n)}</button>`).join('')}</div>
${cur ? `<ol class="how">${how[cur].map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${LINK[cur] ? `<a class="goto" href="${LINK[cur]}" target="_blank" rel="noopener">${esc(t('open', cur))}</a>` : ''}` : ''}</div>
<div class="note"><p>${esc(t('warn'))}</p><a href="${x.w.of ? 'https://www.groteroutepaden.be/nl/treinstapper-' + x.w.of : 'https://grsentiers.be/TOPO/PAGE/Page%20Topos.html'}" target="_blank" rel="noopener">${esc(t(x.w.of ? 'offi' : 'offw'))}</a><br><a href="${t('checkUrl')}" target="_blank" rel="noopener">${esc(t('check'))}</a></div></div>`;
}
function draw() {
  const n = res.length, sun = dayInfo(S.date).sun, fid = document.activeElement && document.activeElement.id;
  $('count').textContent = n === 0 ? t('n0') : n === 1 ? t('n1') : t('n', n);
  if (!n) {
    const f = raw.length > 0;
    $('list').innerHTML = `<div class="empty"><svg viewBox="0 0 200 90" aria-hidden="true"><path d="M0 78h200" stroke="#7b5b46" stroke-width="4"/><path d="M30 78V44h84v34" fill="#fff" stroke="#1e2a5a" stroke-width="5"/><path d="M20 44h104" stroke="#ff6b4a" stroke-width="9" stroke-linecap="round"/><circle cx="72" cy="22" r="17" fill="#ffc93c" stroke="#1e2a5a" stroke-width="4"/><path d="M72 13v9l6 4" fill="none" stroke="#1e2a5a" stroke-width="3" stroke-linecap="round"/><path d="M44 64h56M50 64v13M94 64v13" stroke="#43b973" stroke-width="5" stroke-linecap="round"/></svg><p>${esc(f ? t('emptyF', raw.length) : t('empty'))}</p><button type="button" class="big" id="relax">${esc(f ? t('reset') : t('later'))}</button></div>`;
    return;
  }
  const show = all ? res : res.slice(0, 12), extra = res.find((x) => x.id === sel); if (extra && !show.includes(extra)) show.unshift(extra);
  const L = t('legend');
  $('list').innerHTML = `<div class="legend" aria-hidden="true"><span><i style="background:#ff6b4a;border-bottom:4px solid #1e2a5a"></i>${esc(L.train)}</span><span><i style="background:#43b973"></i>${esc(L.walk)}</span><span><i style="background:#cfd3ea"></i>${esc(L.dark)}</span></div>` + show.map((x) => {
    const op = x.id === sel;
    return `<article class="card${op ? ' open' : ''}" data-i="${x.id}" id="${x.w.id}"><button type="button" class="head" id="c-${x.id}" aria-expanded="${op}"><h3>${esc(nm(x.a))} ${ARROW}<span class="sr">${esc(t('arrow'))}</span> ${esc(nm(x.b))}</h3><span class="km">${num(x.w.km)} km</span><span class="facts"><span>${esc(t('up', upOf(x)))}</span><span>${esc(t('softP', x.w.soft))}</span><span>${esc(t('greenP', x.w.green))}</span></span>${bar(x, sun)}<span class="sum"><span>${esc(`${t('go')} ${chgT(x.go)}, ${t('back')} ${chgT(x.back)}`)}</span><b>${esc(t('homeAt', hm(x.home)))}</b></span></button>${op ? detail(x, sun) : ''}</article>`;
  }).join('') + (!all && n > 12 ? `<div class="more"><button type="button" class="big" id="more">${esc(t('showAll', n))}</button></div>` : '');
  if (fid && !/^(f|v|o|d)-/.test(fid) && $(fid) && $('list').contains($(fid))) $(fid).focus({ preventScroll: true });
}
function choose(id, scroll) {
  sel = sel === id ? null : id; app = null; hot = null;
  const x = res.find((q) => q.id === sel); vb = x ? M[x.w.m].b.slice() : FULL.slice(); if (x) { const r = ratio(), w = Math.min(vb[2], vb[3] / r); vb = [vb[0] + (vb[2] - w) / 2, vb[1] + (vb[3] - w * r) / 2, w, w * r]; }
  try { history.replaceState(null, '', x ? '#' + x.w.id : location.pathname + location.search); } catch { /* sandbox */ }
  draw(); map();
  if (x && scroll && view === 'list') $(x.w.id).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
async function download() {
  const x = res.find((q) => q.id === sel); if (!x) return;
  const name = `${nm(x.a)} - ${nm(x.b)} (${num(x.w.km)} km)`, file = `${fold(nm(x.a))}-${fold(nm(x.b))}-${Math.round(x.w.km)}km`.replace(/ /g, '-') + '.gpx', text = gpx(x.w, x.rev, name, t('warn'));
  const say = (k) => { if ($('said')) $('said').textContent = t(k); };
  if (downloads) { try { await downloads.save({ filename: file, data: text }); say('dlOk'); } catch { say('dlNo'); } return; }
  if (window.claude) { say('dlNo'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/gpx+xml' })); a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('dlOk');
}

// ---------- kaart ----------
const CK = Math.cos(50.5 * Math.PI / 180) * 250, px = ([lo, la]) => [(lo - 2.5) * CK, (51.55 - la) * 250];
const CITY = [['Antwerpen-Centraal', ['Antwerpen', 'Anvers', 'Antwerp']], ['Gent-Sint-Pieters', ['Gent', 'Gand', 'Ghent']], ['Brussel-Centraal', ['Brussel', 'Bruxelles', 'Brussels']], ['Brugge', ['Brugge', 'Bruges', 'Bruges']], ['Hasselt', ['Hasselt', 'Hasselt', 'Hasselt']], ['Namur', ['Namen', 'Namur', 'Namur']], ['Mons', ['Bergen', 'Mons', 'Mons']], ['Arlon', ['Aarlen', 'Arlon', 'Arlon']], ['Liège-Guillemins', ['Luik', 'Liège', 'Liège']], ['Tournai', ['Doornik', 'Tournai', 'Tournai']], ['Oostende', ['Oostende', 'Ostende', 'Ostend']]];
const ratio = () => { const e = $('map'); return e.clientHeight && e.clientWidth ? e.clientHeight / e.clientWidth : 560 / 640; };
function fit(b) { const r = ratio(), w = Math.max(b[2], b[3] / r), h = w * r; return [b[0] + (b[2] - w) / 2, b[1] + (b[3] - h) / 2, w, h]; }
const shape = (w) => (w._d ??= 'M' + track(w, false).map((p) => px(p).map((v) => v.toFixed(2)).join(' ')).join('L'));
const coarse = (w) => (w._c ??= 'M' + track(w, false).filter((_, i, a) => i % 6 === 0 || i === a.length - 1).map((p) => px(p).map((v) => v.toFixed(1)).join(' ')).join('L'));
function map() {
  if (!D) return;
  const box = $('map'), v = vb === null ? FULL : fit(vb), W0 = box.clientWidth || 600, z = v[2] / W0, act = hot ?? sel, cur = res.find((x) => x.id === act), S1 = res.find((x) => x.id === sel), near = v[2] < 200;
  box.setAttribute('viewBox', v.map((n) => n.toFixed(2)).join(' ')); box.classList.toggle('zoomed', v[2] < 600);
  const taken = [[v[0] + v[2] - 66 * z, v[1], 66 * z, 172 * z]], label = (x, y, text, fs, op = '') => { const w = text.length * fs * 0.56 * z, h = fs * 1.25 * z, r = x + w + 12 * z > v[0] + v[2], x0 = r ? x - w - 9 * z : x + 9 * z, y0 = y - h / 2; if (x < v[0] || x > v[0] + v[2] || y < v[1] + h || y > v[1] + v[3] - h || taken.some((q) => x0 < q[0] + q[2] && x0 + w > q[0] && y0 < q[1] + q[3] && y0 + h > q[1])) return ''; taken.push([x0, y0, w, h]); return `<text x="${(x + (r ? -9 : 9) * z).toFixed(2)}" y="${(y + fs * 0.35 * z).toFixed(2)}" text-anchor="${r ? 'end' : 'start'}" font-size="${(fs * z).toFixed(2)}" stroke-width="${(4 * z).toFixed(2)}" ${op}>${esc(text)}</text>`; };
  const dot = (p, r, f) => `<circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${(r * z).toFixed(2)}" fill="${f}" stroke="#1e2a5a" stroke-width="${(3 * z).toFixed(2)}"/>`;
  let h = `<image href="maps/be.webp" x="0" y="0" width="640" height="530"/><path d="${D.out}" fill="none" stroke="#fff" stroke-width="${2 * z}"/>`;
  if (S1 && v[2] < 330) { const b = M[S1.w.m].b; h += `<image href="maps/${S1.w.m}.webp" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" preserveAspectRatio="none"/>`; }
  h += `<path d="${D.rail}" fill="none" stroke="#7c6f9c" stroke-width="${(near ? 2 : 1.3) * z}" opacity="${near ? .5 : .75}"/>`;
  const trip = S1 || cur; if (trip) { const dd = [...trip.go.legs, ...trip.back.legs].map((l) => 'M' + l.via.map((i) => D.xy[i].join(' ')).join('L')).join(''); h += `<path d="${dd}" fill="none" stroke="#fff" stroke-width="${8 * z}" stroke-linejoin="round"/><path d="${dd}" fill="none" stroke="#1e2a5a" stroke-width="${4 * z}" stroke-linejoin="round"/>`; }
  const others = near && S1 ? [] : res.filter((x) => x.id !== act);
  h += others.map((x) => `<g class="w" data-i="${x.id}"><path d="${coarse(x.w)}" fill="none" stroke="transparent" stroke-width="${16 * z}"/><path d="${coarse(x.w)}" fill="none" stroke="#fff" stroke-width="${5 * z}" stroke-linejoin="round"/><path d="${coarse(x.w)}" fill="none" stroke="#e0432a" stroke-width="${2.6 * z}" stroke-linejoin="round"/></g>`).join('');
  let labels = '';
  if (cur) {
    const p = shape(cur.w), a = D.xy[cur.a], b = D.xy[cur.b], tr = track(cur.w, cur.rev), A = near ? px(tr[0]) : a, B = near ? px(tr[tr.length - 1]) : b;
    h += `<g class="w" data-i="${cur.id}"><path d="${p}" fill="none" stroke="#fff" stroke-width="${10 * z}" stroke-linejoin="round" stroke-linecap="round"/><path d="${p}" fill="none" stroke="#e0432a" stroke-width="${5.5 * z}" stroke-linejoin="round" stroke-linecap="round"/></g>` + dot(A, 8, '#ffc93c') + dot(B, 8, '#fff');
    labels += label(A[0], A[1], nm(cur.a), 16) + label(B[0], B[1], nm(cur.b), 16);
  }
  if (!near) { [...new Set([o, d])].forEach((i) => { h += dot(D.xy[i], 9, '#1e2a5a'); labels += label(...D.xy[i], nm(i), 15); }); CITY.forEach(([k, n]) => { const i = engine.find(k); if (i >= 0) labels += label(...D.xy[i], n[li()], 13, 'opacity=".85"'); }); }
  else if (S1) M[S1.w.m].pl.forEach(([n, x, y, r]) => { labels += label(x, y, pl(n), r < 2 ? 15 : 13, 'opacity=".85"'); });
  box.innerHTML = h + labels;
  $('mapnote').textContent = S1 ? `${nm(S1.a)} ${t('arrow')} ${nm(S1.b)}, ${num(S1.w.km)} km. ${t('mapSel')}` : t('mapHint');
}
function zoom(f, cx = 0.5, cy = 0.5) {
  const v = fit(vb), w = Math.max(6, Math.min(640, v[2] * f)); if (w >= 639) { vb = FULL.slice(); map(); return; }
  const k = w / v[2]; vb = [v[0] + v[2] * (1 - k) * cx, v[1] + v[3] * (1 - k) * cy, w, v[3] * k]; map();
}
function mapEvents() {
  const m = $('map'), P = new Map(); let g = null, moved = false, raf = 0;
  const start = () => { const p = [...P.values()], v = fit(vb); g = { v, p, r: m.getBoundingClientRect() }; };
  m.addEventListener('pointerdown', (e) => { P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = false; start(); });
  m.addEventListener('pointermove', (e) => {
    if (!P.has(e.pointerId) || !g) return; P.set(e.pointerId, [e.clientX, e.clientY]); const q = [...P.values()], s = g.v[2] / g.r.width;
    if (q.length === 1) { const dx = q[0][0] - g.p[0][0], dy = q[0][1] - g.p[0][1]; if (!moved && Math.hypot(dx, dy) < 6) return; if (g.v[2] >= 600) return; moved = true; if (!m.hasPointerCapture(e.pointerId)) m.setPointerCapture(e.pointerId); vb = [g.v[0] - dx * s, g.v[1] - dy * s, g.v[2], g.v[3]]; }
    else if (g.p.length > 1) { moved = true; const ds = (a) => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1, f = ds(g.p) / ds(q), w = Math.max(6, Math.min(640, g.v[2] * f)), k = w / g.v[2], cx = ((g.p[0][0] + g.p[1][0]) / 2 - g.r.left) / g.r.width, cy = ((g.p[0][1] + g.p[1][1]) / 2 - g.r.top) / g.r.height; vb = [g.v[0] + g.v[2] * (1 - k) * cx, g.v[1] + g.v[3] * (1 - k) * cy, w, g.v[3] * k]; }
    cancelAnimationFrame(raf); raf = requestAnimationFrame(map);
  });
  const up = (e) => { P.delete(e.pointerId); if (P.size) start(); else g = null; };
  m.addEventListener('pointerup', up); m.addEventListener('pointercancel', up); m.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !moved) up(e); });
  m.addEventListener('click', (e) => { if (moved) { moved = false; return; } const w = e.target.closest('.w'); if (w && +w.dataset.i !== sel) choose(+w.dataset.i, true); });
  m.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = m.getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.15 : 0.87, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
  $('zoom').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; if (b.dataset.z === 'all') { vb = FULL.slice(); map(); } else zoom(b.dataset.z === 'in' ? 0.6 : 1.67); });
  new ResizeObserver(() => map()).observe(m);
}

// ---------- bediening ----------
function events() {
  $('langs').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (!b) return; S.lang = b.dataset.l; texts(); $('langs').querySelector(`[data-l=${S.lang}]`).focus(); if (D) { $('o').value = nm(o); $('d').value = nm(d); apply(); } });
  $('form').addEventListener('submit', (e) => e.preventDefault());
  for (const k of ['date', 't0', 't1']) $(k).addEventListener('change', (e) => { if (!e.target.value) { e.target.value = S[k]; return; } S[k] = e.target.value; later(); });
  $('sort').addEventListener('change', (e) => { S.sort = e.target.value; apply(); });
  $('filters').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'f-reset') Object.assign(S, structuredClone(NOF)); else if (b.dataset.b) S[b.dataset.b] = !S[b.dataset.b];
    else { const k = b.dataset.k, v = k === 'prov' ? b.dataset.v : +b.dataset.v; S[k] = S[k].includes(v) ? S[k].filter((x) => x !== v) : [...S[k], v]; }
    all = false; apply();
  });
  $('filters').addEventListener('change', (e) => { const k = e.target.dataset.s; if (!k) return; S[k] = +e.target.value; if (k === 'speed' || k === 'pause') search(); else apply(); });
  $('ftog').addEventListener('click', () => { $('filters').classList.toggle('show'); filters(); });
  $('views').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; filters(); $('v-' + view).focus(); map(); });
  const L = $('list');
  L.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('head')) choose(+b.closest('.card').dataset.i);
    else if (b.id === 'dl') download();
    else if (b.dataset.app) { app = app === +b.dataset.app ? null : +b.dataset.app; draw(); }
    else if (b.id === 'more') { all = true; draw(); L.querySelectorAll('.head')[12]?.focus({ preventScroll: true }); }
    else if (b.id === 'relax') { if (raw.length) Object.assign(S, structuredClone(NOF)); else { S.t1 = hm(Math.min(1439, Math.max(mins(S.t0), mins(S.t1)) + 120)); $('t1').value = S.t1; } search(); }
  });
  const hover = (i) => { if (hot !== i) { hot = i; map(); } };
  L.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || sel !== null) return; const c = e.target.closest('.card'); hover(c ? +c.dataset.i : null); });
  L.addEventListener('pointerleave', () => hover(null));
}

async function start() {
  texts(); events(); $('count').textContent = t('loading');
  Object.assign($('date'), { value: S.date, min: FIRST, max: LAST }); $('t0').value = S.t0; $('t1').value = S.t1;
  try {
    const get = async (f) => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error(f); return r.json(); };
    const [a, b] = await Promise.all([get('timetable'), get('walks')]); D = a; W = b.walks; M = b.maps;
  } catch (e) { console.error(e); D = null; $('count').textContent = t('fail'); return; }
  engine = createEngine(D, W);
  o = Math.max(0, engine.find(saved.o) >= 0 ? engine.find(saved.o) : engine.find('Brussel-Centraal')); d = engine.find(saved.d) >= 0 ? engine.find(saved.d) : o;
  $('o').value = nm(o); $('d').value = nm(d);
  combo('o', () => o, (i) => { const same = o === d; o = i; if (same) { d = i; $('d').value = nm(i); $('d').removeAttribute('aria-invalid'); } later(); });
  combo('d', () => d, (i) => { d = i; later(); });
  mapEvents(); search();
  const want = W.findIndex((w) => '#' + w.id === location.hash); if (want >= 0 && res.some((x) => x.id === want)) choose(want, true);
  if (window.claude && window.claude.use) downloads = await window.claude.use('downloads');
}
start();
