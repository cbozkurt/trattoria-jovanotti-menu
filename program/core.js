/* Ortak mantık: sunucu (Worker) ve demo aynı dosyayı kullanır. */
(function (G) {
'use strict';
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const uid = () => (G.crypto.randomUUID ? G.crypto.randomUUID() : [...G.crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !isNaN(Date.parse(s + 'T00:00:00Z'));
const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
/* Tarihler 'YYYY-MM-DD'; hesaplar UTC gün numarasıyla, saat dilimi kaymaz. */
const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / DAY);
const fromDayNo = n => new Date(n * DAY).toISOString().slice(0, 10);
const addDays = (d, n) => fromDayNo(dayNo(d) + n);
const weekday = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = Pazartesi
const monday = d => addDays(d, -weekday(d));
const localDate = (t = Date.now()) => { const x = new Date(t); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const localTime = t => { const x = new Date(t); return pad(x.getHours()) + ':' + pad(x.getMinutes()); };
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
const span = s => { const b = dayNo(s.date) * 1440, a = mins(s.start); let e = mins(s.end); if (e <= a) e += 1440; return [b + a, b + e]; };
/* b = mola [başlangıç, bitiş]; çalışma süresinden düşülür. */
const pause = s => { if (!s.b) return 0; let d = mins(s.b[1]) - mins(s.b[0]); if (d <= 0) d += 1440; return d / 60; };
const hours = s => { const [a, b] = span(s); return (b - a) / 60 - pause(s); };
const pauseOk = s => { if (!s.b) return true; if (!isTime(s.b[0]) || !isTime(s.b[1])) return false; const [a, e] = span(s); let x = dayNo(s.date) * 1440 + mins(s.b[0]); if (x < a) x += 1440; return x >= a && x + pause(s) * 60 <= e && pause(s) * 60 < e - a; };
/* Gerçekleşen vardiya: kayıt yoksa plan geçerlidir, gelinmediyse null. */
const actual = s => !s.real ? s : s.real.absent ? null : { ...s, start: s.real.start, end: s.real.end, b: s.real.b };

/* ---------- Vardiya kuralları ---------- */
const DEFAULT_SETTINGS = { resv: { online: false, dur: 120, max: 10, full: 80, per: 20, perK: 30 }, firm: 'Trattoria Jovanotti, Maria Theresien-Siedlung, Schedlerstraße 18, 2601 Sollenau', rest: 11, dayMax: 10, open: [null, ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00']] };

function busyHit(busy, userId, shift) {
  const [a, b] = span(shift), d0 = dayNo(shift.date);
  for (const x of busy) {
    if (x.userId !== userId) continue;
    for (let d = d0 - 1; d <= d0 + 1; d++) {
      const date = fromDayNo(d);
      if (x.date ? x.date !== date : x.weekday !== weekday(date)) continue;
      let from = d * 1440, to = from + 1440;
      if (x.from) { to = from + mins(x.to); from += mins(x.from); if (to <= from) to += 1440; }
      if (from < b && to > a) return x;
    }
  }
  return null;
}
/* Bir kişinin bir vardiyaya neden uygun olmadığını döndürür; boş liste = uygun. */
function blockers(user, shift, all, busy, cfg) {
  const out = [];
  if (!(user.roles || []).includes(shift.role)) out.push('role');
  if (busyHit(busy, user.id, shift)) out.push('busy');
  const [a, b] = span(shift), wk = monday(shift.date);
  let week = hours(shift), day = week; const days = new Set([shift.date]);
  for (const s of all) {
    if (s.staffId !== user.id || s.id === shift.id) continue;
    const [c, d] = span(s);
    if (c < b && d > a) out.push('overlap');
    else if (s.date !== shift.date && (c >= b ? c - b : a - d) < cfg.rest * 60) out.push('rest');
    if (s.date === shift.date) day += hours(s);
    if (monday(s.date) === wk) { week += hours(s); days.add(s.date); }
  }
  if (day > cfg.dayMax) out.push('dayMax');
  if (week > (user.maxHours || 40)) out.push('weekMax');
  if (days.size > (user.maxDays || 5)) out.push('daysMax');
  return [...new Set(out)];
}
/* target: doldurulacak hafta; context: komşu haftanın vardiyaları (dinlenme için). Dolu vardiyalara dokunmaz. */
function autoAssign(target, context, staff, busy, cfg) {
  const people = staff.filter(u => u.kind === 'staff' && u.active !== false);
  const fixed = new Set(target.filter(s => s.staffId).map(s => s.id));
  let best = null;
  for (let round = 0; round < 24; round++) {
    let seed = round * 7919 + 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const cur = target.map(s => ({ ...s })), all = cur.concat(context), h = {};
    const ok = (u, s) => !blockers(u, s, all, busy, cfg).length;
    const w0 = cur.length ? monday(cur[0].date) : '';
    for (const s of all) if (s.staffId && monday(s.date) === w0) h[s.staffId] = (h[s.staffId] || 0) + hours(s);
    const set = (s, u) => { if (s.staffId) h[s.staffId] -= hours(s); s.staffId = u ? u.id : null; if (u) h[u.id] = (h[u.id] || 0) + hours(s); };
    const load = u => (h[u.id] || 0) / (u.maxHours || 40);
    const pick = s => people.filter(u => ok(u, s)).sort((x, y) => load(x) - load(y) || (round ? rnd() - .5 : 0))[0];
    const open = cur.filter(s => !s.staffId);
    const flex = new Map(open.map(s => [s.id, people.filter(u => ok(u, s)).length + (round ? rnd() * 2 : 0)]));
    open.sort((x, y) => flex.get(x.id) - flex.get(y.id) || (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    for (const s of open) { const u = pick(s); if (u) set(s, u); }
    /* Boş kalanlar için tek adımlı yer değiştirme */
    for (const s of open) {
      if (s.staffId) continue;
      outer: for (const u of people) {
        if (!(u.roles || []).includes(s.role) || busyHit(busy, u.id, s)) continue;
        for (const x of cur) {
          if (x.staffId !== u.id || fixed.has(x.id)) continue;
          set(x, null);
          if (ok(u, s)) { set(s, u); const v = pick(x); if (v) { set(x, v); break outer; } set(s, null); }
          set(x, u);
        }
      }
    }
    const missing = cur.filter(s => !s.staffId).length, l = people.map(load), m = l.reduce((a, b) => a + b, 0) / (l.length || 1);
    const score = missing * 1000 + l.reduce((a, b) => a + (b - m) ** 2, 0);
    if (!best || score < best.score) best = { score, shifts: cur, missing };
  }
  return best || { shifts: [], missing: 0 };
}
function shiftsFromTemplates(tpls, mon, settings) {
  const out = [];
  for (let d = 0; d < 7; d++) {
    if (settings.open && !settings.open[d]) continue;
    for (const t of tpls) if (t.days.includes(d)) for (let i = 0; i < t.count; i++)
      out.push({ id: uid(), date: addDays(mon, d), name: t.name, role: t.role, start: t.start, end: t.end, b: t.b || null, staffId: null });
  }
  return out;
}

/* ---------- Rapor ---------- */
function report(products, moves, alerts, from, to) {
  const len = to - from, map = new Map(products.map(p => [p.id, { id: p.id, name: p.name, de: p.de, unit: p.unit, cat: p.cat, price: p.price || 0, qty: p.qty, used: 0, waste: 0, came: 0, prev: 0, outs: 0 }]));
  const daily = {};
  for (const m of moves) {
    const r = map.get(m.productId); if (!r) continue;
    /* Sayımda eksik çıkan miktar da kullanım sayılır. */
    const used = m.type === 'use' || (m.type === 'count' && m.delta < 0) ? -m.delta : 0;
    if (m.at >= from && m.at < to) {
      r.used += used;
      if (m.type === 'waste') r.waste -= m.delta;
      if (m.type === 'in') r.came += m.delta;
      if (used) { const k = localDate(m.at); (daily[r.id] = daily[r.id] || {})[k] = (daily[r.id][k] || 0) + used; }
    } else if (m.at >= from - len && m.at < from) r.prev += used;
  }
  for (const a of alerts) if (a.status === 'out' && a.at >= from && a.at < to && map.has(a.productId)) map.get(a.productId).outs++;
  return { rows: [...map.values()], daily };
}

/* ---------- Finans ---------- */
/* Ciro elle girilir; mal alımı teslimlerden, personel gideri plandaki saatlerden hesaplanır. */
function finance({ sales, expenses, moves, shifts }, users, from, to) {
  const wage = new Map(users.map(u => [u.id, u.wage || 0])), days = {}, c2 = n => Math.round(n * 100) / 100;
  for (let d = dayNo(from); d <= dayNo(to); d++) days[fromDayNo(d)] = { sale: 0, buy: 0, staff: 0, other: 0 };
  const add = (d, k, v) => { if (days[d]) days[d][k] += v || 0; };
  for (const x of sales) add(x.id, 'sale', x.cash + x.card);
  for (const x of expenses) add(x.date, 'other', x.amount);
  for (const m of moves) if (m.type === 'in') add(localDate(m.at), 'buy', m.cost);
  for (const x of shifts) { const r = x.staffId && actual(x); if (r) add(x.date, 'staff', hours(r) * (wage.get(x.staffId) || 0)); }
  const t = { sale: 0, buy: 0, staff: 0, other: 0 };
  for (const d of Object.values(days)) for (const k in t) { d[k] = c2(d[k]); t[k] += d[k]; }
  for (const k in t) t[k] = c2(t[k]);
  return { days, total: t, rest: c2(t.sale - t.buy - t.staff - t.other) };
}

/* ---------- İşlemler ---------- */
/* Masa doluluğu: aynı gün, kalış süresi çakışan etkin rezervasyonların masaları. */
const holds = r => r.state === 'booked' || r.state === 'came';
function busyTables(resvs, r, dur) {
  const s = new Set(), t = mins(r.time);
  for (const x of resvs) if (x.id !== r.id && x.date === r.date && holds(x) && Math.abs(mins(x.time) - t) < dur) for (const id of x.tables || []) s.add(id);
  return s;
}
/* En az boş sandalye bırakan masa; tek masa yetmezse aynı alandan en çok üç masa birleşir. */
function suggestTables(tables, busy, count) {
  const f = tables.filter(t => !busy.has(t.id)).sort((a, b) => a.seats - b.seats), one = f.find(t => t.seats >= count); if (one) return [one.id];
  let best = null, area; const go = (from, ids, seats, left) => { if (seats >= count) { if (!best || ids.length < best.ids.length || (ids.length === best.ids.length && seats < best.seats)) best = { ids, seats }; return; } if (!left) return; for (let i = from; i < f.length; i++) if (!ids.length || f[i].area === area) { if (!ids.length) area = f[i].area; go(i + 1, ids.concat(f[i].id), seats + f[i].seats, left - 1); } };
  go(0, [], 0, 3); return best ? best.ids : [];
}
/* Yarım saat adımıyla yük: misafir, dolu masa, görevdeki salon ve mutfak. Masası seçilmemiş kayıt bir masa sayılır. */
const KITCHEN = ['Mutfak', 'Pizza'];
function dayLoad(resvs, tables, cover, date, cfg) {
  const dur = cfg.resv.dur, R = resvs.filter(r => r.date === date && holds(r)), W = cover.filter(s => s.date === date).map(s => { const a = mins(s.start), e = mins(s.end); return { a, e: e <= a ? e + 1440 : e, role: s.role }; }), o = cfg.open[weekday(date)], t0 = R.map(r => mins(r.time)), out = [];
  let a = o ? mins(o[0]) : 1440, z = o ? (mins(o[1]) > a ? mins(o[1]) : 1440) : 0; a = Math.floor(Math.min(a, ...t0) / 60) * 60; z = Math.min(1440, Math.ceil(Math.max(z, ...t0.map(t => t + 60)) / 60) * 60);
  for (let t = a; t < z; t += 30) {
    const l = R.filter(r => mins(r.time) < t + 30 && mins(r.time) + dur > t), on = f => W.filter(w => w.a <= t && w.e > t && f(w.role)).length;
    out.push({ t, guests: l.reduce((n, r) => n + r.count, 0), used: new Set(l.flatMap(r => r.tables || [])).size + l.filter(r => !(r.tables || []).length).length, salon: on(r => r === 'Salon'), kitchen: on(r => KITCHEN.includes(r)) });
  }
  return { points: out, planned: W.length > 0, tables: tables.length, seats: tables.reduce((n, x) => n + x.seats, 0) };
}
/* Günün uyarıları, her türden en ağır an. Plan hiç yoksa yalnızca bir kişinin bakabileceğinden çok misafir varsa uyarır. */
function loadWarnings(d, cfg) {
  const c = cfg.resv, out = [], worst = (f, v) => d.points.filter(f).reduce((b, p) => !b || v(p) > v(b) ? p : b, null);
  if (d.tables) { const p = worst(p => p.used / d.tables * 100 >= c.full || p.guests / d.seats * 100 >= c.full, p => Math.max(p.used / d.tables, p.guests / d.seats)); if (p) out.push({ k: 'full', ...p, tables: d.tables, seats: d.seats }); }
  for (const [k, per] of [['salon', c.per], ['kitchen', c.perK]]) { const need = p => Math.ceil(p.guests / per), p = worst(p => p.guests > 0 && p[k] < need(p) && (d.planned || p.guests >= per), p => need(p) - p[k] + p.guests / 1e4); if (p) out.push({ k, ...p, have: p[k], need: need(p) }); }
  return out;
}
/* Misafirin seçebileceği saatler: yarım saatte bir, kapanıştan bir saat öncesine kadar, bugün için en erken bir saat sonrası. */
function bookSlots(open, date, now) {
  const o = open[weekday(date)]; if (!o) return []; const a = mins(o[0]); let b = mins(o[1]); if (b <= a) b += 1440; b = Math.min(b, 1440); const min = date === localDate(now) ? mins(localTime(now)) + 60 : 0, out = [];
  for (let t = Math.ceil(a / 30) * 30; t <= b - 60; t += 30) if (t >= min) out.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')); return out;
}

/* Günlük kontrol: o gün yapılması gereken işler. since: görev eklenmeden önceki günler eksik sayılmaz. */
const dueTasks = (tasks, date) => tasks.filter(t => t.days.includes(weekday(date)) && (!t.since || t.since <= date));
/* Tabak maliyeti: malzeme miktarı ürün birimiyle (kg, L, adet) tutulur. Fiyat KDV dahil, oranlar KDV hariç hesaplanır. */
function recipeCost(r, products) {
  const m = new Map(products.map(p => [p.id, p])); let cost = r.extra || 0, missing = 0;
  for (const l of r.lines) { const p = m.get(l.productId); if (p && p.price) cost += l.qty * p.price; else missing++; }
  const net = r.price / (1 + (r.vat || 0) / 100); return { cost, net, left: net - cost, pct: net > 0 ? cost / net * 100 : null, missing };
}

class Err extends Error { constructor(code) { super(code); this.code = code; } }
const need = (c, code = 'bad') => { if (!c) throw new Err(code); };
const str = (v, n = 80) => String(v == null ? '' : v).trim().slice(0, n);
const num = (v, max = 1e6) => { const n = Math.round(Number(v) * 1000) / 1000; need(Number.isFinite(n) && Math.abs(n) <= max); return n; };
const safeUser = u => { const { hash, ...r } = u; return r; };
const noWage = u => { const { wage, ...r } = u; return r; };

const PERM = {
  state: 'oks', ver: 'oks', lang: 'oks',
  status: 'ok', move: 'ok', undo: 'ok', missing: 'ok',
  alert: 'o', product: 'o', productDel: 'o', user: 'o', userDel: 'o', code: 'o', tpl: 'o', tplDel: 'o', settings: 'o',
  report: 'o', moves: 'o', weekMake: 'o', weekCopy: 'o', hours: 'o', real: 'o', confirmMonth: 'o', weekClear: 'o', assign: 'o', shift: 'o', shiftDel: 'o', publish: 'o', seen: 'os',
  supplier: 'o', supplierDel: 'o', order: 'o', orderAuto: 'o', orderState: 'o', orderReceive: 'o', sale: 'o', expense: 'o', expenseDel: 'o', finance: 'o',
  check: 'ok', uncheck: 'ok', checks: 'o', task: 'o', taskDel: 'o', resv: 'os', resvState: 'os', resvDel: 'os', resvSet: 'o', table: 'o', tableDel: 'o', book: 'g', bookInfo: 'g', recipe: 'o', recipeDel: 'o',
  week: 'os', busy: 'os', busyDel: 'os'
};
const K = { owner: 'o', kitchen: 'k', staff: 's', guest: 'g' };

/* ctx: { store, user, now, push(users, text), hash(code) } */
async function handle(ctx, op, a = {}) {
  const { store, user: me, now } = ctx, own = me.kind === 'owner';
  need(Object.hasOwn(PERM, op), 'bad'); need(PERM[op].includes(K[me.kind]), 'forbidden');
  const get = async (c, id) => { const x = await store.get(c, str(id, 64)); need(x, 'gone'); return x; };
  const settings = async () => { const m = await store.get('meta', 'settings') || {}; return { ...DEFAULT_SETTINGS, ...m, resv: { ...DEFAULT_SETTINGS.resv, ...m.resv } }; };
  const tell = async (aud, tr, de, url) => {
    const users = (await store.list('user')).filter(u => u.active !== false && (aud === 'owner' ? u.kind === 'owner' : aud.includes(u.id)));
    await store.put('notif', { id: uid(), at: now, aud: aud === 'owner' ? ['owner'] : aud, tr, de }, now);
    await ctx.push(users, { tr, de, url });
  };
  const raise = async (p, status, note) => {
    const old = p.alertId && await store.get('alert', p.alertId);
    if (old && old.state !== 'done') {
      const worse = old.status === 'low' && status === 'out';
      if (!worse && old.status === status && !note) return;
      await store.put('alert', { ...old, status, note: note || old.note, state: worse ? 'open' : old.state, at: worse ? now : old.at, by: me.name }, worse ? now : old.at);
      if (!worse) return;
    } else {
      const al = { id: uid(), productId: p.id, name: p.name, de: p.de, status, note: note || '', at: now, by: me.name, state: 'open' };
      await store.put('alert', al, now); p.alertId = al.id;
      await store.patch('product', p.id, { alertId: al.id });
    }
    const de = p.de || p.name, n = note ? ' · ' + note : '';
    if (status === 'out') await tell('owner', ['Bitti: ' + p.name, 'Mutfaktan bildirildi' + n], ['Aus: ' + de, 'Meldung aus der Küche' + n]);
    else await tell('owner', ['Az kaldı: ' + p.name, 'Mutfaktan bildirildi' + n], ['Wird knapp: ' + de, 'Meldung aus der Küche' + n]);
  };
  const calm = async p => {
    if (!p.alertId) return;
    const al = await store.get('alert', p.alertId);
    if (al && al.state !== 'done') await store.put('alert', { ...al, state: 'done', doneAt: now }, al.at);
    await store.patch('product', p.id, { alertId: null });
  };
  /* Miktara göre durum: asgari stok altına düşünce kendiliğinden uyarır. */
  const settle = async (id, came, keep) => {
    const p = await get('product', id); let st = p.status;
    if (p.qty != null) st = p.qty <= 0 ? 'out' : p.min && p.qty <= p.min ? 'low' : 'ok'; else if (came) st = 'ok';
    /* Mutfağın elle verdiği uyarıyı normal kullanım kaydı silmesin. */
    const lv = { ok: 0, low: 1, out: 2 }; if (keep && lv[st] < lv[p.status]) st = p.status;
    if (st !== p.status) await store.patch('product', id, { status: st });
    if (st === 'ok') await calm(p); else if (st !== p.status) await raise(p, st, '');
  };

  /* Onaylanmış ayın saatleri arşivdir, değiştirilemez. */
  const lock = async (...dates) => { for (const m of new Set(dates.map(d => d.slice(0, 7)))) need(!(await store.get('monthok', m)), 'confirmed'); };
  const freeOr = async r => { if (!(r.tables || []).length) return; const b = busyTables(await store.list('resv', dayNo(r.date), dayNo(r.date) + 1), r, (await settings()).resv.dur); need(!r.tables.some(id => b.has(id)), 'tabletaken'); };
  /* Kayıt o günü yoğun hale getiriyorsa patrona bir kez haber verir. */
  const putResv = async r => {
    const n = dayNo(r.date), c = await settings(), tables = await store.list('table'), cover = (await store.list('shift', n, n + 1)).filter(x => x.staffId), warn = async () => r.date < localDate(now) ? [] : loadWarnings(dayLoad(await store.list('resv', n, n + 1), tables, cover, r.date, c), c);
    const was = new Set((await warn()).map(x => x.k)); await store.put('resv', r, n);
    for (const w of await warn()) if (!was.has(w.k)) {
      const d = r.date.slice(8) + '.' + r.date.slice(5, 7) + '. ' + String(Math.floor(w.t / 60)).padStart(2, '0') + ':' + String(w.t % 60).padStart(2, '0');
      if (w.k === 'full') await tell('owner', ['Masalar doluyor: ' + d, `${w.tables} masanın ${w.used} tanesi dolu, ${w.guests} kişi bekleniyor`], ['Fast voll: ' + d, `${w.used} von ${w.tables} Tischen belegt, ${w.guests} Personen erwartet`], '/#rezerv');
      else { const sl = w.k === 'salon'; await tell('owner', [(sl ? 'Salonda' : 'Mutfakta') + ' personel az: ' + d, `${w.guests} kişi bekleniyor, planda ${w.have} kişi var, ${w.need} gerekir`], ['Zu wenig ' + (sl ? 'Service: ' : 'Küche: ') + d, `${w.guests} Personen erwartet, ${w.have} eingeteilt, ${w.need} nötig`], '/#vardiya'); }
    }
  };
  const brk = x => x ? [String(x[0]), String(x[1])] : null;
  const vendor = async name => { if (!(await store.list('supplier')).some(x => x.name === name)) await store.put('supplier', { id: uid(), name, phone: '', email: '', note: '' }, 0); };
  const alertsOf = async (o, from, to) => { const ids = new Set(o.lines.map(l => l.productId)); for (const x of await store.list('alert', now - 90 * DAY)) if (x.state === from && ids.has(x.productId)) await store.put('alert', { ...x, state: to, [to + 'At']: now }, x.at); };
  const lines = async (l, min) => {
    need(Array.isArray(l) && l.length <= 100); const out = [];
    for (const x of l) { const p = await get('product', x.productId), q = num(x.qty || 0), price = num(x.price == null ? p.price || 0 : x.price); need(q >= 0 && price >= 0 && !out.some(y => y.productId === p.id)); if (q >= min) out.push({ productId: p.id, name: p.name, de: p.de, unit: p.unit, qty: q, price }); }
    return out;
  };
  const orderNo = async () => (await store.list('order')).reduce((n, o) => Math.max(n, o.no), 0) + 1;

  switch (op) {
    case 'ver': return {};
    case 'lang': need(['tr', 'de'].includes(a.lang)); await store.patch('user', me.id, { lang: a.lang }); return {};
    case 'state': {
      const s = { me: own ? safeUser(me) : noWage(safeUser(me)), settings: await settings() };
      if (own || me.kind === 'kitchen') {
        s.products = await store.list('product'); if (!own) for (const p of s.products) delete p.price;
        s.alerts = (await store.list('alert', now - 45 * DAY)).filter(x => x.state !== 'done');
      }
      if (own || me.kind === 'kitchen') { const n = dayNo(localDate(now)); s.tasks = await store.list('task'); s.checks = await store.list('check', n - 2, n + 1); }
      if (me.kind === 'kitchen') s.names = (await store.list('user')).filter(u => u.kind !== 'kitchen' && u.active !== false).map(u => u.name);
      /* Misafir adı ve telefonu mutfağa gitmez. */
      else { s.resv = await store.list('resv', dayNo(localDate(now)) - 7); s.tables = await store.list('table'); }
      if (own) {
        s.cover = (await store.list('shift', dayNo(localDate(now)) - 7, dayNo(localDate(now)) + 100)).filter(x => x.staffId).map(({ date, start, end, role }) => ({ date, start, end, role }));
        s.recipes = await store.list('recipe');
        s.users = (await store.list('user')).map(safeUser); s.tpls = await store.list('tpl');
        s.busy = await store.list('busy'); s.suppliers = await store.list('supplier');
        s.orders = (await store.list('order', now - 180 * DAY)).reverse();
        s.lastSales = await store.list('sale', dayNo(localDate(now)) - 7);
        s.notifs = (await store.list('notif', now - 14 * DAY)).filter(n => n.aud.includes('owner')).reverse().slice(0, 40);
      } else if (me.kind === 'staff') {
        s.busy = (await store.list('busy')).filter(b => b.userId === me.id);
        s.users = (await store.list('user')).filter(u => u.kind === 'staff').map(u => ({ id: u.id, name: u.name, kind: u.kind }));
        s.notifs = (await store.list('notif', now - 14 * DAY)).filter(n => n.aud.includes(me.id)).reverse().slice(0, 20);
      }
      return s;
    }
    case 'seen': await store.patch('user', me.id, { seen: now }); return {};

    /* Mutfak */
    case 'status': {
      need(['ok', 'low', 'out'].includes(a.status)); const p = await get('product', a.id);
      if (a.status === 'out' && p.qty) {
        const mid = str(a.moveId, 64) || uid();
        await store.put('move', { id: mid, productId: p.id, type: 'count', delta: -p.qty, at: now, by: me.name }, now);
        await store.patch('product', p.id, { qty: 0 });
      }
      /* Miktar bilinmeden "var" denirse eski sayım geçersizdir. */
      if (a.status === 'ok' && p.qty != null && p.qty <= (p.min || 0)) await store.patch('product', p.id, { qty: null });
      await store.patch('product', p.id, { status: a.status });
      if (a.status === 'ok') await calm(p); else await raise(p, a.status, str(a.note, 120));
      return {};
    }
    case 'move': {
      need(['use', 'in', 'waste', 'count'].includes(a.type)); const p = await get('product', a.id), q = num(a.qty), mid = str(a.moveId, 64) || uid();
      need(q > 0 || (a.type === 'count' && q === 0));
      if (await store.get('move', mid)) return {}; // çevrimdışı tekrar gönderim
      const delta = a.type === 'in' ? q : a.type === 'count' ? (p.qty == null ? 0 : num(q - p.qty)) : -q;
      const at = a.at && a.at <= now && a.at > now - 2 * DAY ? a.at : now;
      await store.put('move', { id: mid, productId: p.id, type: a.type, delta, at, by: me.name, first: p.qty == null && a.type === 'count', ...(a.type === 'in' ? { cost: num(q * (own && a.price != null ? num(a.price) : p.price || 0)) } : {}), ...(own && a.orderId ? { orderId: str(a.orderId, 64) } : {}) }, at);
      if (a.type === 'count' || (a.type === 'in' && p.qty == null && p.status === 'out')) await store.patch('product', p.id, { qty: q });
      else await store.inc('product', p.id, 'qty', delta);
      await settle(p.id, a.type === 'in', a.type === 'use' || a.type === 'waste');
      return { moveId: mid };
    }
    case 'undo': {
      const m = await get('move', a.moveId); need(now - m.at < 15 * 60000, 'late');
      await store.del('move', m.id);
      if (m.first) await store.patch('product', m.productId, { qty: null }); else await store.inc('product', m.productId, 'qty', -m.delta);
      const p = await store.get('product', m.productId), al = p && p.alertId && await store.get('alert', p.alertId);
      if (p) await settle(p.id, false, al && al.at < m.at); return {};
    }
    case 'missing': {
      const name = str(a.name); need(name, 'name');
      await store.put('alert', { id: uid(), productId: null, name, status: 'out', note: str(a.note, 120), at: now, by: me.name, state: 'open' }, now);
      await tell('owner', ['Eksik: ' + name, 'Listede olmayan ürün, mutfaktan bildirildi'], ['Fehlt: ' + name, 'Nicht in der Liste, Meldung aus der Küche']);
      return {};
    }

    /* Patron: eksikler ve ürünler */
    case 'alert': {
      const al = await get('alert', a.id); need(['open', 'ordered', 'done'].includes(a.state));
      await store.put('alert', { ...al, state: a.state, [a.state + 'At']: now }, al.at);
      if (a.state === 'done' && al.productId) { const p = await store.get('product', al.productId); if (p) await store.patch('product', p.id, { status: 'ok', alertId: null, ...(p.qty != null && p.qty <= (p.min || 0) ? { qty: null } : {}) }); }
      return {};
    }
    case 'product': {
      const name = str(a.name); need(name, 'name');
      const sup = str(a.supplier); if (sup) await vendor(sup);
      const f = { name, de: str(a.de), cat: str(a.cat, 40) || 'Diğer', unit: str(a.unit, 12) || 'kg', min: num(a.min || 0), price: num(a.price || 0), supplier: str(a.supplier) };
      if (a.id) { await get('product', a.id); await store.patch('product', a.id, f); await settle(a.id, false, true); return { id: a.id }; }
      const p = { id: uid(), ...f, qty: null, status: 'ok' }; await store.put('product', p, 0); return { id: p.id };
    }
    case 'productDel': { const p = await get('product', a.id); await calm(p); await store.del('product', p.id); return {}; }
    case 'report': {
      const from = num(a.from, 1e14), to = num(a.to, 1e14); need(to > from && to - from <= 370 * DAY);
      return { products: await store.list('product'), moves: await store.list('move', from - (to - from), to), alerts: await store.list('alert', from, to) };
    }
    case 'moves': return { moves: (await store.list('move', now - 30 * DAY)).filter(m => m.productId === a.id).reverse().slice(0, 30) };

    /* Satın alma */
    case 'supplier': {
      const name = str(a.name); need(name, 'name'); const f = { name, phone: str(a.phone, 30), email: str(a.email), note: str(a.note, 200) }, all = await store.list('supplier');
      need(!all.some(x => x.name === name && x.id !== a.id), 'dup');
      if (!a.id) { const x = { id: uid(), ...f }; await store.put('supplier', x, 0); return { id: x.id }; }
      const old = await get('supplier', a.id); await store.put('supplier', { ...old, ...f }, 0);
      if (old.name !== name) {
        for (const p of await store.list('product')) if (p.supplier === old.name) await store.patch('product', p.id, { supplier: name });
        for (const o of await store.list('order')) if (o.supplier === old.name) await store.put('order', { ...o, supplier: name }, o.at);
      }
      return { id: old.id };
    }
    case 'supplierDel': { const x = await get('supplier', a.id); for (const p of await store.list('product')) if (p.supplier === x.name) await store.patch('product', p.id, { supplier: '' }); await store.del('supplier', x.id); return {}; }
    case 'order': {
      const sup = str(a.supplier); need(sup, 'supplier'); await vendor(sup); const l = await lines(a.lines, 0), old = a.id && await get('order', a.id); need(l.length, 'lines'); need(!old || old.state === 'draft', 'closed');
      const o = { id: old ? old.id : uid(), no: old ? old.no : await orderNo(), at: old ? old.at : now, by: old ? old.by : me.name, supplier: sup, lines: l, note: str(a.note, 200), state: 'draft' };
      await store.put('order', o, o.at); return { id: o.id };
    }
    /* Açık eksiklerden tedarikçi başına bir taslak; zaten siparişte olan ürün tekrar yazılmaz. */
    case 'orderAuto': {
      const busyIds = new Set((await store.list('order', now - 180 * DAY)).filter(o => o.state === 'draft' || o.state === 'sent').flatMap(o => o.lines.map(l => l.productId))), g = new Map();
      for (const p of await store.list('product')) if (p.status !== 'ok' && !busyIds.has(p.id)) { const k = p.supplier || ''; g.set(k, (g.get(k) || []).concat({ productId: p.id, name: p.name, de: p.de, unit: p.unit, qty: p.min ? num(Math.max(p.min, p.min * 2 - (p.qty || 0))) : 0, price: p.price || 0 })); }
      let no = await orderNo(); const out = [...g].map(([supplier, l]) => ({ id: uid(), no: no++, at: now, by: me.name, supplier, lines: l, note: '', state: 'draft' }));
      await store.putMany('order', out.map(o => [o, o.at])); return { made: out.length };
    }
    case 'orderState': {
      const o = await get('order', a.id); need((o.state === 'draft' && ['sent', 'cancelled'].includes(a.state)) || (o.state === 'sent' && a.state === 'cancelled'), 'closed');
      if (a.state === 'sent') { need(o.supplier, 'supplier'); need(o.lines.length && o.lines.every(l => l.qty > 0), 'qty'); await alertsOf(o, 'open', 'ordered'); }
      else if (o.state === 'sent') await alertsOf(o, 'ordered', 'open');
      if (o.state === 'draft' && a.state === 'cancelled') await store.del('order', o.id); else await store.put('order', { ...o, state: a.state, [a.state + 'At']: now }, o.at);
      return {};
    }
    case 'orderReceive': {
      const o = await get('order', a.id); need(o.state === 'sent', 'closed'); const got = await lines(a.lines, 0.001); need(got.length && got.every(x => o.lines.some(l => l.productId === x.productId)), 'qty');
      for (const l of got) { await handle(ctx, 'move', { id: l.productId, type: 'in', qty: l.qty, price: l.price, orderId: o.id, moveId: o.id + ':' + l.productId.slice(0, 27) }); if (l.price) await store.patch('product', l.productId, { price: l.price }); }
      await store.put('order', { ...o, state: 'received', receivedAt: now, got }, o.at);
      /* Gelmeyen ürün yeniden eksikler listesine döner. */
      await alertsOf({ lines: o.lines.filter(l => !got.some(x => x.productId === l.productId)) }, 'ordered', 'open'); return {};
    }

    /* Günlük kontrol. Kayıt o gün yapılır; internet kesilirse 2 gün içinde gönderilebilir. */
    case 'check': {
      const t = await get('task', a.id), td = localDate(now); need(isDate(a.date) && a.date <= td && a.date >= addDays(td, -2), 'date');
      const c = { id: a.date + ':' + t.id, date: a.date, taskId: t.id, name: t.name, de: t.de, group: t.group, max: t.max, value: null, note: str(a.note, 160), at: a.at && a.at <= now && a.at > now - 2 * DAY ? a.at : now, by: own ? me.name : str(a.who, 50) || me.name };
      if (t.group === 'temp') {
        need(a.value !== '' && a.value != null, 'qty'); c.value = num(a.value, 200); c.over = c.value > t.max; need(!c.over || c.note, 'overnote');
        const old = await store.get('check', c.id);
        if (c.over && !(old && old.over)) await tell('owner', ['Sıcaklık yüksek: ' + t.name, `${c.value} °C, sınır ${t.max} °C · ${c.note}`], ['Temperatur zu hoch: ' + (t.de || t.name), `${c.value} °C, Grenze ${t.max} °C · ${c.note}`]);
      }
      await store.put('check', c, dayNo(a.date)); return {};
    }
    case 'uncheck': { const td = localDate(now); need(isDate(a.date) && a.date <= td && a.date >= addDays(td, -2), 'date'); await store.del('check', a.date + ':' + str(a.id, 64)); return {}; }
    case 'checks': { need(isDate(a.from) && isDate(a.to)); const x = dayNo(a.from), y = dayNo(a.to); need(y >= x && y - x <= 62); return { checks: await store.list('check', x, y + 1) }; }
    case 'task': {
      const old = a.id && await get('task', a.id), t = { id: old ? old.id : uid(), name: str(a.name), de: str(a.de), group: a.group, max: a.group === 'temp' ? num(a.max, 200) : null, days: (a.days || []).map(Number).filter(d => d >= 0 && d < 7), since: old ? old.since : localDate(now) };
      need(t.name, 'name'); need(['open', 'temp', 'clean', 'close'].includes(t.group) && t.days.length); await store.put('task', t, 0); return { id: t.id };
    }
    case 'taskDel': await store.del('task', str(a.id, 64)); return {};

    /* Rezervasyon */
    case 'resv': {
      const old = a.id && await get('resv', a.id), all = await store.list('table'), ids = [...new Set((a.tables || []).slice(0, 10).map(x => str(x, 64)))], r = { ...(old || {}), id: old ? old.id : uid(), date: a.date, time: a.time, name: str(a.name, 60), count: num(a.count, 500), phone: str(a.phone, 30), tables: ids, table: '', note: str(a.note, 200), state: !old || (a.confirm && old.state === 'request') ? 'booked' : old.state, by: old ? old.by : me.name, at: old ? old.at : now };
      need(r.name, 'name'); need(isDate(r.date) && isTime(r.time), 'date'); need(r.count >= 1 && r.count % 1 === 0, 'qty');
      r.table = ids.map(id => { const t = all.find(x => x.id === id); need(t, 'gone'); return t.name; }).join(' + ');
      if (holds(r)) await freeOr(r); await putResv(r); return { id: r.id };
    }
    case 'resvState': { const r = await get('resv', a.id); need(['booked', 'came', 'noshow', 'cancelled', 'declined'].includes(a.state)); const n = { ...r, state: a.state }; if (holds(n) && !holds(r)) await freeOr(n); await putResv(n); return {}; }
    case 'resvSet': { const c = await settings(), v = { dur: num(a.dur, 600), max: num(a.max, 100), full: num(a.full ?? c.resv.full, 100), per: num(a.per ?? c.resv.per, 500), perK: num(a.perK ?? c.resv.perK, 500) }; need(v.dur >= 30 && v.max >= 1 && v.max % 1 === 0 && v.full >= 1 && v.per >= 1 && v.perK >= 1, 'qty'); await store.put('meta', { ...c, id: 'settings', resv: { online: !!a.online, ...v } }, 0); return {}; }
    case 'table': {
      const old = a.id && await get('table', a.id), name = str(a.name, 20), area = str(a.area, 30), seats = num(a.seats, 100), all = await store.list('table'); need(seats >= 1 && seats % 1 === 0, 'qty');
      if (old) { need(name, 'name'); need(!all.some(x => x.name === name && x.id !== old.id), 'duptable'); await store.put('table', { ...old, name, area, seats }, 0); return {}; }
      /* Birden çok masa: kullanılmayan numaralardan devam eder. */
      const n = num(a.n || 1, 60), used = new Set(all.map(x => x.name)), out = []; need(n >= 1 && n % 1 === 0 && all.length + n <= 200, 'qty');
      if (name) { need(n === 1 && !used.has(name), 'duptable'); out.push(name); } else for (let i = 1; out.length < n; i++) if (!used.has(String(i))) out.push(String(i));
      await store.putMany('table', out.map(x => [{ id: uid(), name: x, area, seats }, 0])); return {};
    }
    case 'tableDel': { const t = await get('table', a.id), td = localDate(now); need(!(await store.list('resv', dayNo(td))).some(r => (holds(r) || r.state === 'request') && (r.tables || []).includes(t.id)), 'tableused'); await store.del('table', t.id); return {}; }

    /* Misafir formu: oturumsuz. Boş masa bilgisi verilmez, istek onay bekler. */
    case 'bookInfo': { const c = await settings(); return { on: c.resv.online, open: c.open, max: c.resv.max, firm: c.firm }; }
    case 'book': {
      const c = await settings(), td = localDate(now); need(c.resv.online, 'closed');
      const r = { id: uid(), date: a.date, time: a.time, name: str(a.name, 60), count: num(a.count, 500), phone: str(a.phone, 30), note: str(a.note, 200), tables: [], table: '', state: 'request', by: 'web', lang: ['de', 'en', 'it', 'fr', 'tr'].includes(a.lang) ? a.lang : 'de', at: now };
      need(r.name, 'name'); need(r.phone.replace(/\D/g, '').length >= 6, 'phone'); need(isDate(r.date) && r.date >= td && r.date <= addDays(td, 90) && bookSlots(c.open, r.date, now).includes(r.time), 'date'); need(r.count >= 1 && r.count % 1 === 0 && r.count <= c.resv.max, 'qty');
      const day = await store.list('resv', dayNo(r.date), dayNo(r.date) + 1), tel = r.phone.replace(/\D/g, ''); if (day.some(x => x.state === 'request' && x.phone.replace(/\D/g, '') === tel && x.time === r.time)) return {}; need(day.filter(x => x.state === 'request').length < 60, 'full');
      await store.put('resv', r, dayNo(r.date)); const w = r.date.slice(8) + '.' + r.date.slice(5, 7) + '. ' + r.time;
      await tell('owner', ['Yeni masa isteği: ' + r.name, `${w}, ${r.count} kişi. Onayını bekliyor`], ['Neue Tischanfrage: ' + r.name, `${w}, ${r.count} Personen. Wartet auf Bestätigung`], '/#rezerv'); return {};
    }
    case 'resvDel': await store.del('resv', str(a.id, 64)); return {};

    /* Reçete */
    case 'recipe': {
      const old = a.id && await get('recipe', a.id), ids = new Set((await store.list('product')).map(p => p.id)); need(Array.isArray(a.lines) && a.lines.length <= 60);
      const r = { id: old ? old.id : uid(), name: str(a.name), price: num(a.price || 0), vat: num(a.vat || 0, 100), extra: num(a.extra || 0), lines: a.lines.map(l => ({ productId: str(l.productId, 64), qty: num(l.qty) })), note: str(a.note, 400) };
      need(r.name, 'name'); need(r.lines.length, 'lines'); need(r.price > 0 && r.extra >= 0 && r.vat >= 0 && r.lines.every(l => l.qty > 0), 'qty'); need(r.lines.every(l => ids.has(l.productId) || (old && old.lines.some(x => x.productId === l.productId))), 'gone');
      await store.put('recipe', r, 0); return { id: r.id };
    }
    case 'recipeDel': await store.del('recipe', str(a.id, 64)); return {};

    /* Finans */
    case 'sale': {
      need(isDate(a.date) && a.date <= addDays(localDate(now), 1), 'date'); const cash = num(a.cash || 0), card = num(a.card || 0); need(cash >= 0 && card >= 0);
      if (!cash && !card) await store.del('sale', a.date); else await store.put('sale', { id: a.date, cash, card, note: str(a.note, 120), by: me.name }, dayNo(a.date)); return {};
    }
    case 'expense': { need(isDate(a.date), 'date'); const amount = num(a.amount); need(amount > 0, 'qty'); const old = a.id && await get('expense', a.id), x = { id: old ? old.id : uid(), date: a.date, cat: str(a.cat, 40) || 'Diğer', amount, note: str(a.note, 120), by: me.name }; await store.put('expense', x, dayNo(x.date)); return { id: x.id }; }
    case 'expenseDel': await store.del('expense', str(a.id, 64)); return {};
    case 'finance': {
      need(isDate(a.from) && isDate(a.to)); const x = dayNo(a.from), y = dayNo(a.to); need(y >= x && y - x <= 370);
      return { sales: await store.list('sale', x, y + 1), expenses: await store.list('expense', x, y + 1), shifts: await store.list('shift', x, y + 1), moves: (await store.list('move', (x - 1) * DAY, (y + 2) * DAY)).filter(m => m.type === 'in') };
    }

    /* Kişiler */
    case 'user': {
      const name = str(a.name, 50); need(name, 'name'); need(['owner', 'kitchen', 'staff'].includes(a.kind));
      const f = { name, kind: a.kind, roles: (a.roles || []).slice(0, 8).map(r => str(r, 30)).filter(Boolean), maxHours: num(a.maxHours || 40, 80), maxDays: num(a.maxDays || 5, 7), wage: num(a.wage || 0, 1000), phone: str(a.phone, 30), active: a.active !== false };
      if (a.id) {
        const u = await get('user', a.id); need(u.id !== me.id || (f.kind === 'owner' && f.active), 'self');
        need(u.kind === f.kind, 'kind'); await store.patch('user', u.id, f); if (!f.active) await ctx.logout(u.id); return { id: u.id };
      }
      const u = { id: uid(), ...f, lang: 'tr' }, code = await ctx.newCode(u); u.hash = code.hash;
      await store.put('user', u, 0); return { id: u.id, code: code.code };
    }
    case 'code': { const u = await get('user', a.id), c = await ctx.newCode(u); await store.patch('user', u.id, { hash: c.hash }); if (u.id !== me.id) await ctx.logout(u.id); return { code: c.code }; }
    case 'userDel': {
      const u = await get('user', a.id); need(u.id !== me.id, 'self'); await ctx.logout(u.id);
      /* Adı eski saat kayıtlarında görünmeye devam etsin diye kişi gizlenir, kodu silinir. */
      if (u.kind === 'staff' && (await store.list('shift')).some(x => x.staffId === u.id && x.date <= localDate(now))) await store.patch('user', u.id, { gone: true, active: false, hash: '', phone: '' }); else await store.del('user', u.id);
      for (const b of await store.list('busy')) if (b.userId === u.id) await store.del('busy', b.id);
      for (const s of await store.list('shift', dayNo(localDate(now)))) if (s.staffId === u.id && s.date > localDate(now)) await store.patch('shift', s.id, { staffId: null });
      return {};
    }

    /* Vardiya */
    case 'settings': {
      const open = (a.open || []).slice(0, 7).map(o => { if (!o) return null; need(isTime(o[0]) && isTime(o[1])); return [o[0], o[1]]; }); need(open.length === 7);
      await store.put('meta', { ...(await settings()), id: 'settings', open, rest: num(a.rest, 24), dayMax: num(a.dayMax, 16), firm: str(a.firm, 160) }, 0); return {};
    }
    case 'tpl': {
      const t = { id: a.id ? (await get('tpl', a.id)).id : uid(), name: str(a.name, 40), role: str(a.role, 30), start: a.start, end: a.end, b: brk(a.b), count: num(a.count, 20), days: (a.days || []).map(Number).filter(d => d >= 0 && d < 7) };
      need(t.name && t.role, 'name'); need(isTime(t.start) && isTime(t.end) && t.count >= 1 && t.count % 1 === 0 && t.days.length); need(pauseOk({ ...t, date: '2026-01-01' }), 'pause');
      await store.put('tpl', t, 0); return { id: t.id };
    }
    case 'tplDel': await store.del('tpl', str(a.id, 64)); return {};
    case 'week': {
      need(isDate(a.monday)); const n = dayNo(monday(a.monday)), wk = await store.get('week', fromDayNo(n));
      if (own) return { week: wk, shifts: await store.list('shift', n, n + 7), around: (await store.list('shift', n - 2, n + 9)).filter(s => dayNo(s.date) < n || dayNo(s.date) >= n + 7) };
      return { week: wk, shifts: wk && wk.published ? (await store.list('shift', n, n + 7)).map(({ real, ...x }) => x) : [] };
    }
    case 'weekMake': {
      need(isDate(a.monday)); const m = monday(a.monday), n = dayNo(m);
      if ((await store.list('shift', n, n + 7)).length) return {};
      const list = shiftsFromTemplates(await store.list('tpl'), m, await settings()); need(list.length, 'notpl'); await lock(...list.map(x => x.date));
      await store.putMany('shift', list.map(s => [s, dayNo(s.date)])); return {};
    }
    case 'weekCopy': {
      need(isDate(a.monday)); const m = monday(a.monday), n = dayNo(m), cfg = await settings();
      need(!(await store.list('shift', n, n + 7)).length, 'full');
      const prev = await store.list('shift', n - 7, n); need(prev.length, 'noprev');
      const busy = await store.list('busy'), users = new Map((await store.list('user')).filter(u => u.kind === 'staff' && u.active !== false).map(u => [u.id, u]));
      const all = prev.concat(await store.list('shift', n + 7, n + 9)), out = []; let dropped = 0;
      for (const p of prev.slice().sort((x, y) => span(x)[0] - span(y)[0])) {
        if (cfg.open && !cfg.open[weekday(p.date)]) continue;
        const s = { ...p, id: uid(), date: addDays(p.date, 7), staffId: null, real: null }, u = p.staffId && users.get(p.staffId);
        /* Bu hafta işi olan ya da kuralı aşan kişi taşınmaz, vardiya boş kalır. */
        if (u && !blockers(u, s, all, busy, cfg).length) s.staffId = u.id; else if (p.staffId) dropped++;
        out.push(s); all.push(s);
      }
      need(out.length, 'noprev'); await lock(...out.map(x => x.date)); await store.putMany('shift', out.map(s => [s, dayNo(s.date)])); return { dropped };
    }
    case 'hours': { need(isDate(a.from) && isDate(a.to)); const x = dayNo(a.from), y = dayNo(a.to); need(y >= x && y - x <= 62); return { shifts: await store.list('shift', x, y + 1), ok: a.month ? await store.get('monthok', str(a.month, 7)) : null }; }
    case 'real': {
      const x = await get('shift', a.id), r = a.real; need(x.staffId && x.date <= localDate(now), 'date'); await lock(x.date); let real = null;
      if (r && r.absent) real = { absent: true, note: str(r.note, 80) };
      else if (r) { need(isTime(r.start) && isTime(r.end)); real = { start: r.start, end: r.end, b: brk(r.b), note: str(r.note, 80) }; need(pauseOk({ ...x, ...real }), 'pause'); if (!real.note && real.start === x.start && real.end === x.end && JSON.stringify(real.b) === JSON.stringify(x.b || null)) real = null; }
      await store.put('shift', { ...x, real }, dayNo(x.date)); return {};
    }
    case 'confirmMonth': {
      const m = str(a.month, 7); need(isDate(m + '-01')); if (a.on === false) { await store.del('monthok', m); return {}; }
      need(addDays(localDate(now), 1).slice(0, 7) > m, 'monthopen'); await store.put('monthok', { id: m, by: me.name, at: now }, 0); return {};
    }
    case 'weekClear': { need(isDate(a.monday)); const n = dayNo(monday(a.monday)), l = await store.list('shift', n, n + 7); await lock(...l.map(x => x.date)); for (const s of l) await store.del('shift', s.id); await store.del('week', fromDayNo(n)); return {}; }
    case 'assign': {
      need(Array.isArray(a.list) && a.list.length <= 300); const ids = new Set((await store.list('user')).filter(u => u.kind === 'staff' && !u.gone).map(u => u.id));
      const out = [];
      for (const x of a.list) { const s = await store.get('shift', str(x.id, 64)); if (!s) continue; need(!x.staffId || ids.has(x.staffId), 'gone'); if ((x.staffId || null) === s.staffId) continue; await lock(s.date); out.push([{ ...s, staffId: x.staffId || null, real: null }, dayNo(s.date)]); }
      await store.putMany('shift', out); return {};
    }
    case 'shift': {
      need(isDate(a.date) && isTime(a.start) && isTime(a.end)); const old = a.id && await get('shift', a.id);
      const s = { id: old ? old.id : uid(), date: a.date, name: str(a.name, 40) || str(a.role, 30), role: str(a.role, 30), start: a.start, end: a.end, b: brk(a.b), real: old ? old.real || null : null, staffId: old ? old.staffId : a.staffId ? (await get('user', a.staffId)).id : null }; need(s.role); need(pauseOk(s), 'pause'); await lock(s.date, ...(old ? [old.date] : []));
      await store.put('shift', s, dayNo(s.date)); return { id: s.id };
    }
    case 'shiftDel': { const x = await get('shift', a.id); await lock(x.date); await store.del('shift', x.id); return {}; }
    case 'publish': {
      need(isDate(a.monday)); const m = monday(a.monday), n = dayNo(m), on = a.on !== false;
      await store.put('week', { id: m, published: on, at: now }, n);
      if (on) {
        const ids = [...new Set((await store.list('shift', n, n + 7)).map(s => s.staffId).filter(Boolean))], d = m.split('-').reverse().join('.');
        if (ids.length) await tell(ids, ['Vardiya planı hazır', d + ' haftasının planını görebilirsin'], ['Dienstplan ist da', 'Der Plan für die Woche ab ' + d + ' ist online']);
      }
      return {};
    }
    case 'busy': {
      const userId = own ? (await get('user', a.userId)).id : me.id, allDay = !a.from;
      need(allDay || (isTime(a.from) && isTime(a.to) && a.from !== a.to)); need(a.date ? isDate(a.date) : a.weekday >= 0 && a.weekday < 7);
      const b = { id: uid(), userId, date: a.date || null, weekday: a.date ? null : Number(a.weekday), from: allDay ? null : a.from, to: allDay ? null : a.to, note: str(a.note, 80) };
      const mine = (await store.list('busy')).filter(x => x.userId === userId); need(mine.length < 200);
      if (mine.some(x => x.date === b.date && x.weekday === b.weekday && x.from === b.from && x.to === b.to)) return {};
      await store.put('busy', b, 0);
      if (!own) {
        const today = dayNo(localDate(now)), hit = (await store.list('shift', today, today + 60)).filter(s => s.staffId === me.id && busyHit([b], me.id, s))[0];
        const f = d => d.split('-').reverse().slice(0, 2).join('.'), T = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'], D = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
        const h = b.from ? ' ' + b.from + '–' + b.to : '', w = l => (b.date ? f(b.date) : (l === 'tr' ? 'Her ' + T[b.weekday] : 'Jeden ' + D[b.weekday])) + h;
        await tell('owner', hit ? ['Vardiya çakışması: ' + me.name, `${w('tr')} müsait değil, ama ${f(hit.date)} ${hit.start} vardiyasında`] : [me.name + ' müsait değil', w('tr')],
          hit ? ['Konflikt im Dienstplan: ' + me.name, `${w('de')} nicht verfügbar, aber am ${f(hit.date)} um ${hit.start} eingeteilt`] : [me.name + ' ist nicht verfügbar', w('de')]);
      }
      return { id: b.id };
    }
    case 'busyDel': { const b = await get('busy', a.id); need(own || b.userId === me.id, 'forbidden'); await store.del('busy', b.id); return {}; }
  }
}

/* ---------- Başlangıç verisi (Jovanotti menüsündeki malzemelerden) ---------- */
const P = `Et ve tavuk|kg|Dana kıyma=Rinderfaschiertes;Dana biftek=Beiried;Kuzu pirzola=Lammkoteletts;Domuz pirzola=Schweinskoteletts;Domuz bonfile=Schweinslungenbraten;Tavuk göğsü=Hühnerbrust;Tavuk gyros=Hühnergyros;Kaburga=Spareribs
Balık|kg|Çipura=Goldbrasse;Levrek=Wolfsbarsch;Sudak fileto=Zanderfilet;Somon fileto=Lachsfilet;Kalamar=Calamari;Karides=Riesengarnelen;Deniz mahsulü karışık=Meeresfrüchte;Ton balığı=Thunfisch;Ançüez=Sardellen
Şarküteri|kg|Jambon=Schinken;Pastırma (Speck)=Speck;Salam=Salami;Prosciutto=Rohschinken
Süt ve peynir|kg|Mozzarella=Mozzarella;Manda mozzarella=Büffel-Mozzarella;Parmesan / Grana=Grana;Gorgonzola=Gorgonzola;Beyaz peynir (Feta)=Feta;Cheddar=Cheddar;Krema=Obers:L;Yoğurt=Joghurt;Tereyağı=Butter;Yumurta=Eier:adet
Sebze ve meyve|kg|Domates=Tomaten;Cherry domates=Cherrytomaten;Soğan=Zwiebel;Sarımsak=Knoblauch;Biber=Paprika;Mantar=Champignons;Ispanak=Spinat;Brokoli=Broccoli;Patlıcan=Melanzani;Kabak=Zucchini;Roka=Rucola;Yeşil salata=Blattsalat;Patates=Kartoffeln;Limon=Zitronen;Avokado=Avocado;Fesleğen=Basilikum:demet
Kuru gıda ve konserve|kg|Pizza unu=Pizzamehl;Pizza sosu=Tomatensauce:L;Spagetti=Spaghetti;Penne=Penne;Tagliatelle=Tagliatelle;Pirinç=Reis;Zeytin=Oliven;Enginar=Artischocken;Mısır=Mais;Ananas=Ananas;Kapari=Kapern;Pfefferoni=Pfefferoni;Zeytinyağı=Olivenöl:L;Kızartma yağı=Frittieröl:L
Dondurulmuş|kg|Patates kızartması=Pommes;Kroket=Kroketten;Künefe=Künefe:adet;Vanilyalı dondurma=Vanilleeis:L`;
const seedProducts = () => P.split('\n').flatMap(l => { const [cat, unit, items] = l.split('|'); return items.split(';').map(x => { const [name, r] = x.split('='), [de, u] = r.split(':'); return { id: uid(), name, de, cat, unit: u || unit, min: 0, price: 0, supplier: '', qty: null, status: 'ok' }; }); });
const seedTpls = () => [
  ['Mutfak sabah', 'Mutfak', '10:00', '16:00', 2, [1, 2, 3, 4, 5, 6]], ['Mutfak akşam', 'Mutfak', '16:00', '21:30', 2, [1, 2, 3, 4, 5, 6]],
  ['Salon sabah', 'Salon', '10:30', '16:00', 1, [1, 2, 3, 4, 5, 6]], ['Salon akşam', 'Salon', '16:00', '21:30', 1, [1, 2, 3]], ['Salon akşam', 'Salon', '16:00', '21:30', 2, [4, 5, 6]]
].map(([name, role, start, end, count, days]) => ({ id: uid(), name, role, start, end, count, days }));

/* Başlangıç listesi, patron değiştirir. Sınırlar: soğutma en çok 6 °C, derin dondurucu en çok -15 °C (hedef -18). */
const seedTasks = () => [
  ['temp', 'Buzdolabı 1', 'Kühlschrank 1', 6], ['temp', 'Buzdolabı 2', 'Kühlschrank 2', 6], ['temp', 'Derin dondurucu', 'Tiefkühler', -15],
  ['open', 'Eller, tezgâh ve ekipman temiz', 'Hände, Arbeitsflächen und Geräte sauber'], ['open', 'Son kullanma tarihleri kontrol edildi', 'Mindesthaltbarkeit geprüft'], ['open', 'Sabun, havlu ve dezenfektan dolu', 'Seife, Papier und Desinfektion aufgefüllt'],
  ['clean', 'Tezgâh ve kesme tahtaları dezenfekte edildi', 'Arbeitsflächen und Schneidbretter desinfiziert'], ['clean', 'Zemin yıkandı', 'Boden gereinigt'], ['clean', 'Fritöz ve ocak temizlendi', 'Fritteuse und Herd gereinigt'],
  ['close', 'Yiyecekler kapatıldı ve etiketlendi', 'Lebensmittel abgedeckt und beschriftet'], ['close', 'Çöpler çıkarıldı', 'Müll entsorgt'], ['close', 'Ocak, fırın ve gaz kapalı', 'Herd, Ofen und Gas aus']
].map(([group, name, de, max = null]) => ({ id: uid(), group, name, de, max, days: [1, 2, 3, 4, 5, 6], since: localDate() }));

G.Core = { dayLoad, loadWarnings, busyTables, suggestTables, bookSlots, holds, dueTasks, recipeCost, seedTasks, DAY, uid, dayNo, addDays, weekday, monday, localDate, hours, span, pause, actual, busyHit, blockers, autoAssign, shiftsFromTemplates, report, finance, handle, Err, seedProducts, seedTpls, DEFAULT_SETTINGS, safeUser };
})(globalThis);
