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
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
const span = s => { const b = dayNo(s.date) * 1440, a = mins(s.start); let e = mins(s.end); if (e <= a) e += 1440; return [b + a, b + e]; };
const hours = s => { const [a, b] = span(s); return (b - a) / 60; };

/* ---------- Vardiya kuralları ---------- */
const DEFAULT_SETTINGS = { rest: 11, dayMax: 10, open: [null, ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00'], ['11:00', '21:00']] };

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
      out.push({ id: uid(), date: addDays(mon, d), name: t.name, role: t.role, start: t.start, end: t.end, staffId: null });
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

/* ---------- İşlemler ---------- */
class Err extends Error { constructor(code) { super(code); this.code = code; } }
const need = (c, code = 'bad') => { if (!c) throw new Err(code); };
const str = (v, n = 80) => String(v == null ? '' : v).trim().slice(0, n);
const num = (v, max = 1e6) => { const n = Math.round(Number(v) * 1000) / 1000; need(Number.isFinite(n) && Math.abs(n) <= max); return n; };
const safeUser = u => { const { hash, ...r } = u; return r; };

const PERM = {
  state: 'oks', ver: 'oks', lang: 'oks',
  status: 'ok', move: 'ok', undo: 'ok', missing: 'ok',
  alert: 'o', product: 'o', productDel: 'o', user: 'o', userDel: 'o', code: 'o', tpl: 'o', tplDel: 'o', settings: 'o',
  report: 'o', moves: 'o', weekMake: 'o', weekCopy: 'o', hours: 'o', weekClear: 'o', assign: 'o', shift: 'o', shiftDel: 'o', publish: 'o', seen: 'os',
  week: 'os', busy: 'os', busyDel: 'os'
};
const K = { owner: 'o', kitchen: 'k', staff: 's' };

/* ctx: { store, user, now, push(users, text), hash(code) } */
async function handle(ctx, op, a = {}) {
  const { store, user: me, now } = ctx, own = me.kind === 'owner';
  need(Object.hasOwn(PERM, op), 'bad'); need(PERM[op].includes(K[me.kind]), 'forbidden');
  const get = async (c, id) => { const x = await store.get(c, str(id, 64)); need(x, 'gone'); return x; };
  const settings = async () => ({ ...DEFAULT_SETTINGS, ...(await store.get('meta', 'settings') || {}) });
  const tell = async (aud, tr, de) => {
    const users = (await store.list('user')).filter(u => u.active !== false && (aud === 'owner' ? u.kind === 'owner' : aud.includes(u.id)));
    await store.put('notif', { id: uid(), at: now, aud: aud === 'owner' ? ['owner'] : aud, tr, de }, now);
    await ctx.push(users, { tr, de });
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

  switch (op) {
    case 'ver': return {};
    case 'lang': need(['tr', 'de'].includes(a.lang)); await store.patch('user', me.id, { lang: a.lang }); return {};
    case 'state': {
      const s = { me: safeUser(me), settings: await settings() };
      if (own || me.kind === 'kitchen') {
        s.products = await store.list('product');
        s.alerts = (await store.list('alert', now - 45 * DAY)).filter(x => x.state !== 'done');
      }
      if (own) {
        s.users = (await store.list('user')).map(safeUser); s.tpls = await store.list('tpl');
        s.busy = await store.list('busy');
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
      await store.put('move', { id: mid, productId: p.id, type: a.type, delta, at, by: me.name, first: p.qty == null && a.type === 'count' }, at);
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

    /* Kişiler */
    case 'user': {
      const name = str(a.name, 50); need(name, 'name'); need(['owner', 'kitchen', 'staff'].includes(a.kind));
      const f = { name, kind: a.kind, roles: (a.roles || []).slice(0, 8).map(r => str(r, 30)).filter(Boolean), maxHours: num(a.maxHours || 40, 80), maxDays: num(a.maxDays || 5, 7), active: a.active !== false };
      if (a.id) {
        const u = await get('user', a.id); need(u.id !== me.id || (f.kind === 'owner' && f.active), 'self');
        need(u.kind === f.kind, 'kind'); await store.patch('user', u.id, f); if (!f.active) await ctx.logout(u.id); return { id: u.id };
      }
      const u = { id: uid(), ...f, lang: 'tr' }, code = await ctx.newCode(u); u.hash = code.hash;
      await store.put('user', u, 0); return { id: u.id, code: code.code };
    }
    case 'code': { const u = await get('user', a.id), c = await ctx.newCode(u); await store.patch('user', u.id, { hash: c.hash }); if (u.id !== me.id) await ctx.logout(u.id); return { code: c.code }; }
    case 'userDel': {
      const u = await get('user', a.id); need(u.id !== me.id, 'self'); await ctx.logout(u.id); await store.del('user', u.id);
      for (const b of await store.list('busy')) if (b.userId === u.id) await store.del('busy', b.id);
      for (const s of await store.list('shift', dayNo(localDate(now)))) if (s.staffId === u.id) await store.patch('shift', s.id, { staffId: null });
      return {};
    }

    /* Vardiya */
    case 'settings': {
      const open = (a.open || []).slice(0, 7).map(o => { if (!o) return null; need(isTime(o[0]) && isTime(o[1])); return [o[0], o[1]]; }); need(open.length === 7);
      await store.put('meta', { id: 'settings', open, rest: num(a.rest, 24), dayMax: num(a.dayMax, 16) }, 0); return {};
    }
    case 'tpl': {
      const t = { id: a.id ? (await get('tpl', a.id)).id : uid(), name: str(a.name, 40), role: str(a.role, 30), start: a.start, end: a.end, count: num(a.count, 20), days: (a.days || []).map(Number).filter(d => d >= 0 && d < 7) };
      need(t.name && t.role, 'name'); need(isTime(t.start) && isTime(t.end) && t.count >= 1 && t.count % 1 === 0 && t.days.length);
      await store.put('tpl', t, 0); return { id: t.id };
    }
    case 'tplDel': await store.del('tpl', str(a.id, 64)); return {};
    case 'week': {
      need(isDate(a.monday)); const n = dayNo(monday(a.monday)), wk = await store.get('week', fromDayNo(n));
      if (own) return { week: wk, shifts: await store.list('shift', n, n + 7), around: (await store.list('shift', n - 2, n + 9)).filter(s => dayNo(s.date) < n || dayNo(s.date) >= n + 7) };
      return { week: wk, shifts: wk && wk.published ? await store.list('shift', n, n + 7) : [] };
    }
    case 'weekMake': {
      need(isDate(a.monday)); const m = monday(a.monday), n = dayNo(m);
      if ((await store.list('shift', n, n + 7)).length) return {};
      const list = shiftsFromTemplates(await store.list('tpl'), m, await settings()); need(list.length, 'notpl');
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
        const s = { ...p, id: uid(), date: addDays(p.date, 7), staffId: null }, u = p.staffId && users.get(p.staffId);
        /* Bu hafta işi olan ya da kuralı aşan kişi taşınmaz, vardiya boş kalır. */
        if (u && !blockers(u, s, all, busy, cfg).length) s.staffId = u.id; else if (p.staffId) dropped++;
        out.push(s); all.push(s);
      }
      need(out.length, 'noprev'); await store.putMany('shift', out.map(s => [s, dayNo(s.date)])); return { dropped };
    }
    case 'hours': { need(isDate(a.from) && isDate(a.to)); const x = dayNo(a.from), y = dayNo(a.to); need(y >= x && y - x <= 62); return { shifts: await store.list('shift', x, y + 1) }; }
    case 'weekClear': { need(isDate(a.monday)); const n = dayNo(monday(a.monday)); for (const s of await store.list('shift', n, n + 7)) await store.del('shift', s.id); await store.del('week', fromDayNo(n)); return {}; }
    case 'assign': {
      need(Array.isArray(a.list) && a.list.length <= 300); const ids = new Set((await store.list('user')).filter(u => u.kind === 'staff').map(u => u.id));
      const out = [];
      for (const x of a.list) { const s = await store.get('shift', str(x.id, 64)); if (!s) continue; need(!x.staffId || ids.has(x.staffId), 'gone'); out.push([{ ...s, staffId: x.staffId || null }, dayNo(s.date)]); }
      await store.putMany('shift', out); return {};
    }
    case 'shift': {
      need(isDate(a.date) && isTime(a.start) && isTime(a.end)); const old = a.id && await get('shift', a.id);
      const s = { id: old ? old.id : uid(), date: a.date, name: str(a.name, 40) || str(a.role, 30), role: str(a.role, 30), start: a.start, end: a.end, staffId: old ? old.staffId : a.staffId ? (await get('user', a.staffId)).id : null }; need(s.role);
      await store.put('shift', s, dayNo(s.date)); return { id: s.id };
    }
    case 'shiftDel': await store.del('shift', str(a.id, 64)); return {};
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

G.Core = { DAY, uid, dayNo, addDays, weekday, monday, localDate, hours, span, busyHit, blockers, autoAssign, shiftsFromTemplates, report, handle, Err, seedProducts, seedTpls, DEFAULT_SETTINGS, safeUser };
})(globalThis);
