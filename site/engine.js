// Reisplanner in de browser: doorzoekt de hele dienstregeling (connection scan).
// Tijden zijn minuten sinds middernacht. Dagtypes: week, za, zo.
export const PLATFORM = 5; // minuten van perron tot vertrek van de wandeling
const LATE = 9999;

export function createEngine(D, walks) {
  const cache = {}, N = D.names.length;

  function net(day) {
    if (cache[day]) return cache[day];
    const c = [], T = D.T[day];
    let start = 0, trip = 0;
    for (let i = 0; i < T.length; i += 2) {
      start += T[i];
      const [cat, stops, arr, dwell, flags] = D.P[T[i + 1]];
      let dep = start;
      for (let j = 1; j < stops.length; j++) {
        const at = start + arr[j];
        // [vertrek, aankomst, van, naar, rit, volgnr, opstappen mag, uitstappen mag, treinsoort]
        c.push([dep, at, stops[j - 1], stops[j], trip, j, !(flags && flags[j - 1] & 1), !(flags && flags[j] & 2), cat]);
        dep = at + dwell[j];
      }
      trip++;
    }
    c.sort((x, y) => x[0] - y[0] || (x[4] === y[4] ? x[5] - y[5] : x[1] - y[1]));
    const legs = Array.from({ length: trip }, () => []);
    c.forEach((k) => { legs[k[4]].push(k); });
    legs.forEach((l) => l.sort((x, y) => x[5] - y[5]));
    return (cache[day] = { c, trips: trip, legs });
  }

  function first(c, t) {
    let a = 0, b = c.length;
    while (a < b) { const m = (a + b) >> 1; if (c[m][0] < t) a = m + 1; else b = m; }
    return a;
  }

  // vroegste aankomst in elk station
  function forward(day, from, t0, target = -1) {
    const { c, trips } = net(day), ready = new Int32Array(N).fill(LATE), arr = new Int32Array(N).fill(LATE), on = new Uint8Array(trips);
    ready[from] = t0; arr[from] = t0;
    for (let i = first(c, t0); i < c.length; i++) {
      const k = c[i];
      if (target >= 0 && k[0] >= arr[target]) break;
      if (!on[k[4]]) { if (k[6] && ready[k[2]] <= k[0]) on[k[4]] = 1; else continue; }
      if (k[7] && k[1] < arr[k[3]]) { arr[k[3]] = k[1]; ready[k[3]] = Math.min(ready[k[3]], k[1] + D.chg[k[3]]); }
    }
    return arr;
  }

  // laatste vertrek dat nog op tijd aankomt, met de ritten
  function latest(day, o, d, t0, t1) {
    if (o === d) return { dep: t1, arr: t1, legs: [] };
    const { c, legs: trips } = net(day), by = new Int32Array(N).fill(-1), next = [], exit = new Map();
    let best = null;
    by[d] = t1;
    for (let i = first(c, t1 + 1) - 1; i >= 0; i--) {
      const k = c[i];
      if (k[0] < t0 || (best && k[0] < best.dep)) break;
      if (k[7] && k[1] <= by[k[3]] && !exit.has(k[4])) exit.set(k[4], { k, next: next[k[3]] });
      if (!exit.has(k[4]) || !k[6]) continue;
      const v = k[0] - D.chg[k[2]];
      if (k[2] === o) { if (!best || k[0] > best.dep) best = { dep: k[0], e: { b: k, x: exit.get(k[4]) } }; }
      else if (v > by[k[2]] && k[2] !== d) { by[k[2]] = v; next[k[2]] = { b: k, x: exit.get(k[4]) }; }
    }
    if (!best) return null;
    const legs = [];
    for (let e = best.e; e; e = e.x.next) {
      const part = trips[e.b[4]].filter((k) => k[5] >= e.b[5] && k[5] <= e.x.k[5]);
      legs.push({ from: e.b[2], to: e.x.k[3], dep: e.b[0], arr: e.x.k[1], cat: e.b[8], via: [e.b[2], ...part.map((k) => k[3])] });
    }
    return { dep: legs[0].dep, arr: legs[legs.length - 1].arr, legs };
  }

  // stapduur: tempo op het vlakke, plus 1 minuut per 10 hoogtemeter
  const walkMinutes = (w, reversed, speed) => Math.round(w.km / speed * 60 + (reversed ? w.down : w.up) / 10);

  function search({ day, o, d, t0, t1, speed, pause }) {
    if (t1 <= t0) return [];
    const A = forward(day, o, t0), out = [], memo = new Map();
    const home = (from, t) => {
      if (from === d) return t;
      const k = from * 2000 + t;
      if (!memo.has(k)) memo.set(k, forward(day, from, t, d)[d]);
      return memo.get(k);
    };
    walks.forEach((w, id) => {
      const opts = [];
      for (const rev of [false, true]) {
        const a = rev ? w.b : w.a, b = rev ? w.a : w.b;
        if (A[a] >= LATE) continue;
        const s = A[a] + (a === o ? 0 : PLATFORM), min = walkMinutes(w, rev, speed), e = s + min + pause;
        if (e > t1) continue;
        const h = home(b, b === d ? e : e + 3);
        if (h > t1) continue;
        const go = latest(day, o, a, t0, A[a]), back = latest(day, b, d, b === d ? e : e + 3, h);
        if (!go || !back) continue;
        if (!go.legs.length) go.dep = go.arr = t0;
        if (!back.legs.length) back.dep = back.arr = e;
        opts.push({ id, w, rev, a, b, s, e, min, home: h, go, back, train: go.arr - go.dep + back.arr - back.dep, chg: Math.max(0, go.legs.length - 1) + Math.max(0, back.legs.length - 1) });
      }
      if (opts.length) out.push(opts.sort((x, y) => x.train - y.train || x.home - y.home)[0]);
    });
    return out;
  }

  const ix = new Map();
  D.names.forEach((n, i) => n.forEach((v) => { const k = fold(v); if (!ix.has(k)) ix.set(k, i); }));
  D.alias.forEach((a, i) => a.forEach((v) => { const k = fold(v); if (!ix.has(k)) ix.set(k, i); }));
  return { search, find: (v) => ix.get(fold(v)) ?? -1 };
}

export const fold = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// polyline-codering uit scripts/7_sitedata.py
export function decode(s) {
  const out = []; let i = 0, v = 0;
  while (i < s.length) {
    let r = 0, sh = 0, b;
    do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
    v += r & 1 ? ~(r >> 1) : r >> 1; out.push(v);
  }
  return out;
}
export function track(w, reversed) {
  if (!w._pts) { const lo = decode(w.lo), la = decode(w.la), el = decode(w.el); w._pts = lo.map((x, i) => [x / 1e5, la[i] / 1e5, el[i]]); }
  return reversed ? w._pts.slice().reverse() : w._pts;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function gpx(w, reversed, name, desc) {
  const p = track(w, reversed).map(([lo, la, e]) => `<trkpt lat="${la.toFixed(5)}" lon="${lo.toFixed(5)}"><ele>${e}</ele></trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Station-to-station" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
<metadata><name>${esc(name)}</name><desc>${esc(desc)}</desc><copyright author="OpenStreetMap contributors"><license>https://opendatacommons.org/licenses/odbl/1-0/</license></copyright></metadata>
<trk><name>${esc(name)}</name><type>hiking</type><trkseg>
${p}
</trkseg></trk>
</gpx>
`;
}

// feestdagen en zonsondergang
export function dayInfo(iso) {
  const [y, m, d] = iso.split('-').map(Number), dt = Date.UTC(y, m - 1, d), DAY = 864e5;
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, n = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = Date.UTC(y, Math.floor((h + l - 7 * n + 114) / 31) - 1, (h + l - 7 * n + 114) % 31 + 1);
  const fixed = { '1-1': 0, '5-1': 2, '7-21': 5, '8-15': 6, '11-1': 7, '11-11': 8, '12-25': 9 }, mov = { [easter + DAY]: 1, [easter + 39 * DAY]: 3, [easter + 50 * DAY]: 4 };
  const hol = fixed[`${m}-${d}`] ?? mov[dt] ?? -1, wd = new Date(dt).getUTCDay();
  const nr = Math.round((dt - Date.UTC(y, 0, 1)) / DAY) + 1, R = Math.PI / 180, B = 2 * Math.PI * (nr - 81) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), dec = 23.44 * Math.sin(B) * R;
  const H = Math.acos((Math.sin(-0.833 * R) - Math.sin(50.6 * R) * Math.sin(dec)) / (Math.cos(50.6 * R) * Math.cos(dec))) / R;
  const lastSunday = (mo) => { const z = new Date(Date.UTC(y, mo + 1, 0)); return +z - z.getUTCDay() * DAY; };
  const summer = dt >= lastSunday(2) && dt < lastSunday(9);
  return { type: hol >= 0 || wd === 0 ? 'zo' : wd === 6 ? 'za' : 'week', hol, wd, sun: Math.round(720 - 4 * 4.5 - eot + H * 4 + (summer ? 120 : 60)) };
}
