/* Tarayıcıda çalışan deneme sürümü: aynı mantık, örnek veri, sunucu yok. */
(() => {
'use strict';
const C = globalThis.Core, KEY = 'jv-demo-8', D = C.DAY;
let db, who = 'owner';
const copy = x => JSON.parse(JSON.stringify(x));
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* bu sekmeyle sınırlı kalır */ } };
const store = {
  t: c => db[c] = db[c] || [],
  async get(c, id) { const r = this.t(c).find(x => x[0].id === id); return r ? copy(r[0]) : null; },
  async list(c, from, to = 9e15) { return copy(this.t(c).filter(x => from == null || (x[1] >= from && x[1] < to)).sort((a, b) => a[1] - b[1]).map(x => x[0])); },
  async put(c, o, k) { const t = this.t(c), i = t.findIndex(x => x[0].id === o.id); if (i < 0) t.push([copy(o), k || 0]); else t[i] = [copy(o), k || 0]; },
  async putMany(c, l) { for (const [o, k] of l) await this.put(c, o, k); },
  async del(c, id) { db[c] = this.t(c).filter(x => x[0].id !== id); },
  async patch(c, id, f) { const r = this.t(c).find(x => x[0].id === id); if (r) Object.assign(r[0], copy(f)); },
  async inc(c, id, f, d) { const r = this.t(c).find(x => x[0].id === id); if (r && r[0][f] != null) r[0][f] = Math.max(0, Math.round((r[0][f] + d) * 1000) / 1000); }
};
function seed() {
  let s = 42; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, now = Date.now(), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  db = {}; const put = (c, o, k = 0) => store.t(c).push([o, k]);
  const person = (id, name, kind, roles = [], maxHours = 40, maxDays = 5) => put('user', { wage: kind === 'staff' ? (roles.includes('Mutfak') ? 18 : 16.5) : 0, id, name, kind, roles, maxHours, maxDays, active: true, lang: 'tr', seen: kind === 'owner' ? now - 3 * 36e5 : 0 });
  person('owner', 'Patron', 'owner'); person('kitchen', 'Mutfak tableti', 'kitchen');
  person('u1', 'Elif', 'staff', ['Salon'], 30); person('u2', 'Marco', 'staff', ['Mutfak', 'Pizza']); person('u3', 'Deniz', 'staff', ['Mutfak']); person('u4', 'Anna', 'staff', ['Salon', 'Mutfak'], 20, 4); person('u5', 'Kerem', 'staff', ['Mutfak']); person('u6', 'Lena', 'staff', ['Salon'], 25); person('u7', 'Yusuf', 'staff', ['Mutfak'], 30); person('u8', 'Paolo', 'staff', ['Mutfak', 'Pizza']); person('u9', 'Sofia', 'staff', ['Salon'], 30);
  /* ad: stok, uyarı sınırı, birim fiyat, günlük kullanım */
  const X = { 'Mozzarella': [14, 6, 7.2, 4.2], 'Pizza unu': [62, 25, 0.9, 11], 'Pizza sosu': [18, 8, 2.1, 4.5], 'Dana kıyma': [5.5, 4, 9.8, 2.6], 'Dana biftek': [3.2, 3, 21, 1.4], 'Tavuk göğsü': [9, 4, 7.9, 2.9], 'Tavuk gyros': [2.4, 3, 8.5, 1.9], 'Jambon': [4.1, 2, 8.4, 1.2], 'Salam': [3.6, 2, 9.9, 0.9], 'Domates': [8, 5, 2.4, 3.1], 'Mantar': [2.2, 2, 4.6, 1.3], 'Roka': [0, 1, 9.5, 0.6], 'Patates kızartması': [24, 10, 1.7, 5.4], 'Somon fileto': [2.8, 2, 19.5, 0.9], 'Kızartma yağı': [30, 10, 1.9, 2.2], 'Yumurta': [120, 60, 0.22, 24], 'Krema': [7, 4, 3.4, 1.5], 'Soğan': [15, 5, 1.1, 2] };
  for (const p of C.seedProducts()) {
    const x = X[p.name]; if (x) { Object.assign(p, { qty: x[0], min: x[1], price: x[2], supplier: ['Örnek Toptancı', 'Örnek Manav', 'Örnek Kasap'][/Domates|Mantar|Roka|Soğan/.test(p.name) ? 1 : /Dana|Tavuk|Jambon|Salam/.test(p.name) ? 2 : 0], status: x[0] <= 0 ? 'out' : x[0] <= x[1] ? 'low' : 'ok' }); }
    put('product', p); if (!x) continue;
    for (let d = 60; d >= 1; d--) { const at = +t0 - d * D + 19 * 36e5, w = new Date(at).getDay(); if (w === 1) continue; const q = Math.round(x[3] * (w === 0 || w > 4 ? 1.35 : 0.8) * (0.75 + rnd() * 0.5) * 10) / 10; if (q) put('move', { id: C.uid(), productId: p.id, type: 'use', delta: -q, at, by: 'Mutfak tableti' }, at); if (rnd() < 0.02) { const z = Math.max(0.1, Math.round(q * 3) / 10); put('move', { id: C.uid(), productId: p.id, type: 'waste', delta: -z, at: at + 6e5, by: 'Mutfak tableti' }, at + 6e5); } if (d % 4 === 0) put('move', { id: C.uid(), productId: p.id, type: 'in', cost: Math.round(Math.round(x[3] * 4) * x[2] * 100) / 100, delta: Math.round(x[3] * 4), at: at - 36e6, by: 'Mutfak tableti' }, at - 36e6); }
    if (p.status !== 'ok') { const at = now - (p.status === 'out' ? 50 : 190) * 6e4, a = { id: C.uid(), productId: p.id, name: p.name, de: p.de, status: p.status, note: '', at, by: 'Mutfak tableti', state: 'open' }; p.alertId = a.id; put('alert', a, at); const o = p.status === 'out'; put('notif', { id: C.uid(), at, aud: ['owner'], tr: [(o ? 'Bitti: ' : 'Az kaldı: ') + p.name, 'Mutfaktan bildirildi'], de: [(o ? 'Aus: ' : 'Wird knapp: ') + p.de, 'Meldung aus der Küche'] }, at); }
  }
  for (const t of C.seedTpls()) put('tpl', t);
  const pr = n => db.product.find(x => x[0].name === n)[0], line = (n, qty) => { const p = pr(n); return { productId: p.id, name: p.name, de: p.de, unit: p.unit, qty, price: p.price }; };
  ['Örnek Toptancı', 'Örnek Manav', 'Örnek Kasap'].forEach((name, i) => put('supplier', { id: 'sup' + i, name, phone: '', email: '', note: ['Salı ve cuma teslim', 'Her sabah teslim', 'Pazartesi hariç her gün'][i] }));
  const o1 = now - 6 * D, o2 = now - 20 * 36e5, l1 = [line('Dana kıyma', 12), line('Tavuk göğsü', 10)];
  put('order', { id: 'o1', no: 1, at: o1, by: 'Patron', supplier: 'Örnek Kasap', lines: l1, got: l1, note: '', state: 'received', sentAt: o1, receivedAt: o1 + D }, o1);
  put('order', { id: 'o2', no: 2, at: o2, by: 'Patron', supplier: 'Örnek Toptancı', lines: [line('Mozzarella', 15), line('Pizza unu', 50), line('Pizza sosu', 20)], note: '', state: 'sent', sentAt: o2 }, o2);
  const td = C.localDate();
  for (let i = 62; i >= 2; i--) { const d = C.addDays(td, -i), w = C.weekday(d); if (!w) continue; const v = [0, 1250, 1380, 1520, 2150, 2480, 2260][w] * (0.85 + rnd() * 0.3), cash = Math.round(v * 0.38); put('sale', { id: d, cash, card: Math.round(v) - cash, note: '', by: 'Patron' }, C.dayNo(d)); }
  for (const [i, cat, amount] of [[58, 'Kira', 2400], [27, 'Kira', 2400], [40, 'Enerji', 780], [12, 'Enerji', 810], [9, 'Tamir', 190]]) { const date = C.addDays(td, -i); put('expense', { id: C.uid(), date, cat, amount, note: '', by: 'Patron' }, C.dayNo(date)); }
  const m = C.monday(C.localDate()), b = (userId, o) => put('busy', { id: C.uid(), userId, date: null, weekday: null, from: null, to: null, note: '', ...o });
  b('u1', { weekday: 2, note: 'okul' }); b('u4', { weekday: 1, from: '08:00', to: '15:00' }); b('u5', { date: C.addDays(m, 5) }); b('u3', { weekday: 6 }); b('u1', { date: C.addDays(m, 11), note: 'doktor' });
  const base = m, all = n => db[n].map(x => x[0]), plan = C.autoAssign(C.shiftsFromTemplates(all('tpl'), base, C.DEFAULT_SETTINGS), [], all('user'), all('busy'), C.DEFAULT_SETTINGS).shifts;
  for (let w = 0; w < 10; w++) { for (const s of plan) { const date = C.addDays(s.date, -7 * w); put('shift', { ...s, id: C.uid(), date }, C.dayNo(date)); } const id = C.addDays(base, -7 * w); put('week', { id, published: true, at: now }, C.dayNo(id)); }
  const past = all('shift').filter(x => x.staffId && x.date < td).sort((x, y) => x.date < y.date ? 1 : -1); past[3].real = { start: past[3].start, end: past[3].end === '16:00' ? '17:00' : '22:15', b: past[3].end === '16:00' ? ['13:30', '14:00'] : null, note: 'yoğunluk' }; past[14].real = { absent: true, note: 'hastalık' };
  /* Günlük kontrol, rezervasyon ve reçete örnekleri; isimler ve miktarlar uydurmadır. */
  const T = C.seedTasks(), y60 = C.addDays(td, -60), who2 = ['Marco', 'Deniz', 'Kerem', 'Paolo'];
  for (const t of T) { t.since = y60; put('task', t); }
  for (let i = 60; i >= 0; i--) { const date = C.addDays(td, -i); T.forEach((t, j) => { if (!t.days.includes(C.weekday(date)) || (!i && j > 3) || (i === 6 && j > 9)) return; const hot = i === 9 && j === 1, temp = t.group === 'temp', value = !temp ? null : hot ? 9.2 : Math.round((t.max < 0 ? -19.5 : 3) * 10 + rnd() * 18) / 10; put('check', { id: date + ':' + t.id, date, taskId: t.id, name: t.name, de: t.de, group: t.group, max: t.max, value, ...(temp ? { over: hot } : {}), note: hot ? 'Ware umgelagert, Dichtung getauscht' : '', at: Math.min(now, +new Date(date + 'T' + (t.group === 'open' || temp ? '10:1' : '21:2') + j % 10 + ':00')), by: who2[(i + (j > 5)) % 4] }, C.dayNo(date)); }); }
  const op = k => { let d = td; for (;; d = C.addDays(d, 1)) if (C.weekday(d) && !k--) return d; };
  put('meta', { id: 'settings', ...C.DEFAULT_SETTINGS, resv: { ...C.DEFAULT_SETTINGS.resv, online: true } });
  [[1, 2], [2, 2], [3, 4], [4, 4], [5, 4], [6, 4], [7, 6], [8, 6], [9, 8], [10, 2, 1], [11, 4, 1], [12, 4, 1]].forEach(([n, seats, out]) => put('table', { id: 't' + n, name: String(n), area: out ? 'Teras' : 'Salon', seats }));
  [[0, '12:30', 'Huber', 4, [3], ''], [0, '18:00', 'Yılmaz', 6, [7], 'çocuk sandalyesi'], [0, '19:30', 'Gruber', 2, [1], ''], [0, '19:00', 'Moser', 4, [4], ''], [0, '20:00', 'Leitner', 3, [], ''], [1, '18:30', 'Steiner', 8, [9], 'doğum günü'], [2, '19:00', 'Bauer', 3, [5], ''], [3, '12:00', 'Demir', 12, [7, 8], 'aile yemeği'], [3, '18:00', 'Pichler', 8, [9], ''], [3, '18:30', 'Aydın', 6, [7], ''], [3, '18:30', 'Fuchs', 4, [3], ''], [3, '19:00', 'Kaya', 4, [4], ''], [3, '19:00', 'Wallner', 6, [8], ''], [3, '19:00', 'Berger', 4, [5], ''], [3, '19:30', 'Lang', 2, [1], ''], [3, '19:30', 'Koch', 4, [6], ''], [3, '19:00', 'Winter', 4, [11], ''], [3, '18:30', 'Öztürk', 3, [12], ''], [1, '19:00', 'Wagner', 5, null, 'Bitte ruhiger Tisch']].forEach(([k, time, name, count, t, note]) => { const date = op(k), web = !t; put('resv', { id: C.uid(), date, time, name, count, phone: web ? '+43 000 000000' : '', tables: (t || []).map(n => 't' + n), table: (t || []).join(' + '), note, state: web ? 'request' : 'booked', by: web ? 'web' : 'Elif', ...(web ? { lang: 'de' } : {}), at: now }, C.dayNo(date)); });
  for (const [name, price, extra, l] of [['Margherita', 9.5, 0.15, { 'Pizza unu': 0.18, 'Pizza sosu': 0.09, 'Mozzarella': 0.12 }], ['Salami', 11.9, 0.15, { 'Pizza unu': 0.18, 'Pizza sosu': 0.09, 'Mozzarella': 0.12, 'Salam': 0.07 }], ['Spaghetti Bolognese', 10.9, 0.45, { 'Dana kıyma': 0.14, 'Pizza sosu': 0.12 }]]) put('recipe', { id: C.uid(), name, price, vat: 10, extra, note: '', lines: Object.entries(l).map(([n, qty]) => ({ productId: pr(n).id, qty })) });
}
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* yok */ }
if (!db || !db.product) seed();

let chain = Promise.resolve();
globalThis.DEMO = {
  guest: (op, a) => globalThis.DEMO.call(op, a, { id: '', name: 'web', kind: 'guest' }),
  call(op, a, as) {
    const job = chain.then(async () => {
      if (op === 'ver') return {};
      const user = as || await store.get('user', who); let sent = null;
      const out = await C.handle({ store, user, now: Date.now(), logout: async () => {}, newCode: async u => ({ code: String(Math.floor(Math.random() * 9e7) + 1e7).slice(0, u.kind === 'owner' ? 8 : 6), hash: 'demo' }), push: async (us, t) => { sent = [us, t]; } }, op, a) || {};
      if (op !== 'state' && op !== 'week' && op !== 'report') persist();
      if (sent) phone(sent[0].map(u => u.name).join(', '), sent[1]);
      return out;
    });
    chain = job.catch(() => {}); return job;
  }
};
function phone(to, t) {
  const el = document.getElementById('phone'); if (!el) return; const x = document.documentElement.lang === 'de' ? t.de : t.tr; el.textContent = '';
  const mk = (n, v) => { const e = document.createElement(n); e.textContent = v; el.append(e); };
  mk('small', (document.documentElement.lang === 'de' ? 'Mitteilung aufs Handy: ' : 'Telefona giden bildirim: ') + to); mk('b', x[0]); mk('span', x[1]); el.hidden = false; clearTimeout(phone.t); phone.t = setTimeout(() => { el.hidden = true; }, 6000);
}
/* Misafir formu başka sekmede açılır; gelen istek bu sekmeye de düşer. */
addEventListener('storage', e => { if (e.key !== KEY || !e.newValue) return; const n = (db.notif || []).length; db = JSON.parse(e.newValue); const l = db.notif || []; if (globalThis.JV) JV.load(); if (l.length > n && who === 'owner') phone('Patron', l[l.length - 1][0]); });
document.addEventListener('DOMContentLoaded', () => {
  const bar = document.getElementById('demobar'); if (!bar) return;
  const paint = () => bar.querySelectorAll('[data-who]').forEach(b => b.classList.toggle('on', b.dataset.who === who));
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'demoreset') { seed(); persist(); } else who = b.dataset.who; paint(); JV.reset(); try { history.replaceState(null, '', '#'); } catch { /* önemsiz */ } JV.load(); scrollTo(0, 0); });
  paint();
});
})();
