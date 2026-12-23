// Controleert teksten, routes, GPX en de reisplanner. Draai: node scripts/test.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createEngine, dayInfo, gpx, track } from '../site/engine.js';
import { T } from '../site/i18n.js';
const J = (f) => JSON.parse(readFileSync(new URL(`../site/data/${f}.json`, import.meta.url)));
const D = J('timetable'), { walks: W, maps: M } = J('walks'), E = createEngine(D, W);
let bad = 0; const ok = (c, m) => { if (!c) { bad++; if (bad < 20) console.log('FOUT', m); } };
const shape = (v) => (Array.isArray(v) ? `[${v.length}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => k + shape(v[k])).join()}}` : typeof v + (String(v).match(/\{\d\}/g) || []).sort().join(''));
for (const l of ['fr', 'en']) for (const k of Object.keys({ ...T.nl, ...T[l] })) if (k !== 'how') ok(shape(T.nl[k]) === shape(T[l][k]), `tekst ${l}.${k}`);
const dist = (p, q) => { const R = Math.PI / 180, a = Math.sin((q[1] - p[1]) * R / 2) ** 2 + Math.cos(p[1] * R) * Math.cos(q[1] * R) * Math.sin((q[0] - p[0]) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(a)); };
const CK = Math.cos(50.5 * Math.PI / 180) * 250, st = (i) => [D.xy[i][0] / CK + 2.5, 51.55 - D.xy[i][1] / 250];
mkdirSync('/tmp/gpx', { recursive: true });
for (const w of W) {
  const p = track(w, false), km = p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
  ok(Math.abs(km - w.km) / w.km < 0.02, `${w.id} lengte ${km.toFixed(1)} tegenover ${w.km}`);
  ok(dist(p[0], st(w.a)) < 0.25 && dist(p.at(-1), st(w.b)) < 0.25, `${w.id} begint of eindigt niet aan het station`);
  ok(M[w.m], w.id + ' kaart'); writeFileSync(`/tmp/gpx/${w.id}.gpx`, gpx(w, w.a % 2 === 1, `${D.names[w.a][0]} & test`, 'x'));
}
ok(dayInfo('2027-03-29').type === 'zo' && dayInfo('2027-07-21').type === 'zo' && dayInfo('2027-01-23').type === 'za' && dayInfo('2027-01-19').type === 'week' && dayInfo('2027-05-06').hol === 3, 'dagtypes');
ok(['Bruxelles-Central', 'brussel centraal', 'Brussels-Central'].every((n) => E.find(n) === E.find('Brussel-Centraal')) && E.find('Namen') === E.find('Namur') && E.find('nergens') < 0, 'stationsnamen');
const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number); let n = 0, slow = 0; const reach = { week: 0, za: 0, zo: 0 };
for (const day of ['week', 'za', 'zo']) for (let o = part; o < D.names.length; o += parts) {
  const d = o % 3 ? o : (o * 7 + 13) % D.names.length, q = { day, o, d, t0: 480, t1: 1110, speed: 4.5, pause: 30 }, t = performance.now(), r = E.search(q); slow = Math.max(slow, performance.now() - t);
  if (r.length) reach[day]++;
  for (const x of r) {
    n++; const id = `${day} ${D.names[o][0]} ${x.w.id}`; let at = o, tm = q.t0;
    for (const l of x.go.legs) { ok(l.from === at && l.dep >= tm && l.arr > l.dep, id + ' heen'); at = l.to; tm = l.arr + D.chg[at]; }
    ok(at === x.a && x.s >= (x.go.legs.at(-1)?.arr ?? q.t0) && x.e > x.s, id + ' start'); at = x.b; tm = x.e;
    for (const l of x.back.legs) { ok(l.from === at && l.dep >= tm && l.arr > l.dep, id + ' terug'); at = l.to; tm = l.arr + D.chg[at]; }
    ok(at === d && x.home <= q.t1 && x.home === (x.back.legs.at(-1)?.arr ?? x.e), id + ' thuis');
  }
}
console.log(`${W.length} wandelingen, ${n} dagplannen nagekeken, traagste zoekopdracht ${Math.round(slow)} ms, stations met resultaat`, reach);
console.log(bad ? `${bad} fouten` : 'Alles in orde'); process.exit(bad ? 1 : 0);
