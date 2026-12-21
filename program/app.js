(() => {
'use strict';
const C = globalThis.Core, DEMO = globalThis.DEMO, $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
/* Menü paneli ayrı bir sayfadır ve kendi şifresini sorar. Aynı adresteyse burada, değilse yeni sekmede açılır. */
const MENU = new URL(globalThis.MENU_URL || 'https://cbozkurt.github.io/trattoria-jovanotti-menu/panel/', location.href), MENU_IN = !!globalThis.MENU_URL && MENU.origin === location.origin;
const LS = { get(k) { try { return JSON.parse(localStorage.getItem('jv-' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('jv-' + k, JSON.stringify(v)); } catch { /* saklanamazsa bu açılışla sınırlı kalır */ } } };
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let lang = LS.get('lang') || 'tr';
const L = (tr, de) => lang === 'de' ? de : tr;
const loc = () => lang === 'de' ? 'de-AT' : 'tr-TR';
const N = (n, d = 2) => n == null ? '–' : Number(n).toLocaleString(loc(), { maximumFractionDigits: d });
const E = n => Number(n).toLocaleString(loc(), { style: 'currency', currency: 'EUR' });
const parseNum = v => { const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
const DN = () => L('Pzt Sal Çar Per Cum Cmt Paz', 'Mo Di Mi Do Fr Sa So').split(' ');
const dm = d => d.slice(8) + '.' + d.slice(5, 7) + '.';
const when = t => new Date(t).toLocaleString(loc(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const pn = p => lang === 'de' && p.de ? p.de : p.name;
const CAT = { 'Et ve tavuk': 'Fleisch & Huhn', 'Balık': 'Fisch', 'Şarküteri': 'Wurst & Schinken', 'Süt ve peynir': 'Milch & Käse', 'Sebze ve meyve': 'Gemüse & Obst', 'Kuru gıda ve konserve': 'Trockenware', 'Dondurulmuş': 'Tiefkühl', 'Diğer': 'Sonstiges' };
const ROLE = { Mutfak: 'Küche', Salon: 'Service', Pizza: 'Pizza', Bar: 'Bar', Bulaşık: 'Abwasch' };
const UNIT = { adet: 'Stk', demet: 'Bund' };
const cat = c => L(c, CAT[c] || c), rol = r => L(r, ROLE[r] || r), un = u => L(u, UNIT[u] || u);
const ST = s => ({ ok: L('Var', 'Da'), low: L('Az kaldı', 'Wird knapp'), out: L('Bitti', 'Aus') })[s];
const WHY = { role: ['bu görevi yapmıyor', 'andere Funktion'], busy: ['işi var', 'nicht verfügbar'], overlap: ['aynı saatte başka vardiyada', 'gleichzeitig eingeteilt'], rest: ['arada yeterli dinlenme yok', 'zu wenig Ruhezeit'], dayMax: ['günlük saat dolu', 'Tagesstunden voll'], weekMax: ['haftalık saat dolu', 'Wochenstunden voll'], daysMax: ['haftalık gün sayısı dolu', 'Arbeitstage voll'] };
const why = l => l.map(k => L(...WHY[k])).join(', ');
const ERR = { code: ['Kod yanlış.', 'Code ist falsch.'], locked: ['Çok fazla deneme oldu. 15 dakika sonra tekrar dene.', 'Zu viele Versuche. Bitte in 15 Minuten erneut.'], name: ['Ad boş olamaz.', 'Name fehlt.'], gone: ['Bu kayıt silinmiş. Sayfa yenilendi.', 'Eintrag wurde gelöscht. Seite ist aktualisiert.'], late: ['15 dakikadan eski kayıt geri alınamaz. Sayım girerek düzelt.', 'Nach 15 Minuten nicht mehr rückgängig. Bitte Zählung eingeben.'], self: ['Kendi patron hesabını kapatamazsın.', 'Das eigene Chef-Konto kann nicht entfernt werden.'], full: ['Bu haftada zaten vardiya var. Kopyalamak için önce haftayı sil.', 'Diese Woche hat schon Dienste. Zum Kopieren zuerst löschen.'], noprev: ['Geçen haftada kopyalanacak vardiya yok.', 'Letzte Woche gibt es keine Dienste.'], notpl: ['Önce Ayarlar bölümünde vardiya saatlerini gir.', 'Zuerst unter Einstellungen Schichtzeiten anlegen.'], net: ['İnternet yok. Bağlantı gelince tekrar dene.', 'Kein Internet. Bitte später erneut.'], noconfig: ['Sunucu ayarı eksik: APP_SECRET ve SETUP_CODE girilmeli.', 'Serverkonfiguration fehlt: APP_SECRET und SETUP_CODE.'], bad: ['Eksik ya da hatalı bilgi var. Alanları kontrol et.', 'Angaben fehlen oder sind ungültig.'] };
const errText = c => L(...(ERR[c] || ['Kaydedilemedi. Tekrar dene.', 'Nicht gespeichert. Bitte erneut.']));

/* ---------- Bağlantı ---------- */
let S = null, view = 'load', online = true, code = '', loginErr = '';
let tab = '', kcat = '', q = '', wk = C.monday(C.localDate()), W = null, R = null, period = LS.get('period') || 7, range = null, team = false, byP = LS.get('byp') === true, area = '', stockF = 'all';
async function raw(op, a) {
  if (DEMO) return DEMO.call(op, a || {});
  let r; try { r = await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, ...a }) }); } catch { throw Object.assign(new Error('net'), { code: 'net' }); }
  const j = await r.json().catch(() => ({ error: 'server' }));
  if (j.error) { if (j.error === 'login') { S = null; view = 'login'; render(); } throw Object.assign(new Error(j.error), { code: j.error }); }
  return j;
}
/* Mutfak kayıtları internet kopunca tablette bekler, sırayla gönderilir. */
let queue = LS.get('queue') || [], flushing = false;
async function flush() {
  if (flushing) return; flushing = true;
  while (queue.length) { try { await raw(queue[0].op, queue[0].a); online = true; } catch (e) { if (e.code === 'net' || e.code === 'login') { online = e.code !== 'net'; break; } toast(errText(e.code)); } queue.shift(); LS.set('queue', queue); }
  flushing = false;
}
async function kitchenSend(op, a) { queue.push({ op, a: { ...a, at: Date.now() } }); LS.set('queue', queue); await flush(); await load(); }
async function load() {
  try {
    const s = await raw('state'); online = true; S = s; if (S.me.lang && !LS.get('lang')) lang = S.me.lang; view = 'app'; LS.set('state', S);
    if (!tab) { const h = location.hash.slice(1), T = tabs().map(t => t[0]); tab = T.includes(h) ? h : T[0] || ''; }
    if (S.me.kind !== 'kitchen') await loadWeek(); if (tab === 'rapor') await loadReport();
  } catch (e) {
    if (e.code === 'net') { online = false; if (!S && (S = LS.get('state'))) { view = 'app'; if (!tab) tab = (tabs()[0] || [''])[0]; } }
    else if (e.code === 'login') { const h = await raw('hello').catch(() => ({})); view = h.setup ? 'setup' : 'login'; }
    else { loginErr = errText(e.code); view = 'login'; }
  }
  render();
}
const loadWeek = async () => { W = await raw('week', { monday: wk }); };
async function loadReport() {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0); let from, to;
  if (period === 'x' && range) { from = +new Date(range[0] + 'T00:00:00'); const e = new Date(range[1] + 'T00:00:00'); e.setDate(e.getDate() + 1); to = +e; }
  else { const e = new Date(t0); e.setDate(e.getDate() + 1); const f = new Date(e); f.setDate(f.getDate() - (period === 'x' ? 7 : period)); from = +f; to = +e; }
  const r = await raw('report', { from, to }); R = { ...C.report(r.products, r.moves, r.alerts, from, to), from, to };
}
/* Kaydeder, tazeler; hata olursa pencere açık kalır. */
async function save(op, a, keep) { try { const r = await raw(op, a); if (!keep) dlg.close(); await load(); return r; } catch (e) { const el = dlg.open && $('#dlg .err'); if (el) el.textContent = errText(e.code); else toast(errText(e.code)); if (e.code === 'gone') load(); return null; } }

/* ---------- Ortak parçalar ---------- */
let tt;
function toast(text, btn) { clearTimeout(tt); $('#toast').innerHTML = `<div><span class="sp">${esc(text)}</span>${btn ? `<button class="b sm" data-a="toastgo">${esc(btn[0])}</button>` : ''}</div>`; toast.go = btn && btn[1]; tt = setTimeout(() => { $('#toast').innerHTML = ''; }, btn ? 8000 : 4500); }
function open(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const head = t => `<header><h2>${esc(t)}</h2><button type="button" class="b sm" data-a="close">${L('Kapat', 'Schließen')}</button></header>`;
const opt = (l, v, f = x => x) => l.map(x => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(f(x))}</option>`).join('');
const langBtn = () => `<button class="b sm" data-a="lang" aria-label="${L('Almancaya geç', 'Auf Türkisch wechseln')}">${L('DE', 'TR')}</button>`;
const roles = () => [...new Set(['Mutfak', 'Salon', 'Pizza', 'Bar', 'Bulaşık', ...((S && S.tpls) || []).map(t => t.role), ...((S && S.users) || []).flatMap(u => u.roles || [])])];
const byId = (l, id) => (l || []).find(x => x.id === id);
const qty = p => p.qty == null ? L('sayılmadı', 'nicht gezählt') : N(p.qty) + ' ' + un(p.unit);

function render() {
  document.documentElement.lang = lang;
  const f = document.activeElement, fid = f && f.id && app.contains(f) ? [f.id, f.selectionStart] : null, sc = ['.shelf', '.rail'].map(s => $(s) && [$(s).scrollTop, $(s).scrollLeft]);
  app.innerHTML = view === 'load' ? `<div class="log"><div><img src="logo.png" alt="Trattoria Jovanotti"></div></div>` : view !== 'app' ? vLogin() : (online ? '' : `<div class="off">${L('İnternet yok. Girdiklerin tablette bekliyor, bağlantı gelince gönderilecek.', 'Kein Internet. Eingaben warten am Gerät und werden später gesendet.')}${queue.length ? ' (' + queue.length + ')' : ''}</div>`) + (S.me.kind === 'kitchen' ? vKitchen() : vMain());
  ['.shelf', '.rail'].forEach((s, i) => { if (sc[i] && $(s)) { $(s).scrollTop = sc[i][0]; $(s).scrollLeft = sc[i][1]; } });
  if (fid && $('#' + fid[0])) { const e = $('#' + fid[0]); e.focus(); try { e.setSelectionRange(fid[1], fid[1]); } catch { /* sayı alanı */ } }
  menuFrame();
  const k = $('.kit'); if (k) k.style.setProperty('--hd', Math.round(k.getBoundingClientRect().top + scrollY) + 'px');
}

/* ---------- Giriş ---------- */
const pad = (extra = '⌫') => `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}<button type="button" data-k="${extra === ',' ? ',' : 'x'}">${extra === ',' ? ',' : L('Sil', 'Neu')}</button><button type="button" data-k="0">0</button><button type="button" data-k="b" aria-label="${L('Son rakamı sil', 'Letzte Ziffer löschen')}">⌫</button></div>`;
function vLogin() {
  if (view === 'setup') return `<div class="log"><div><img src="logo.png" alt="Trattoria Jovanotti"><h1>${L('İlk kurulum', 'Ersteinrichtung')}</h1><label>${L('Kurulum kodu', 'Einrichtungscode')}<input id="su-code" autocomplete="off"></label><label>${L('Adın', 'Dein Name')}<input id="su-name" autocomplete="name"></label><p class="err">${esc(loginErr)}</p><button class="b hot" data-a="setup">${L('Kur', 'Einrichten')}</button></div></div>`;
  return `<div class="log"><div><img src="logo.png" alt="Trattoria Jovanotti"><p style="text-align:center">${L('Giriş kodunu yaz', 'Zugangscode eingeben')}</p><div class="val">${'•'.repeat(code.length) || '&nbsp;'}</div><p class="err" role="alert">${esc(loginErr)}</p>${pad()}<button class="b hot" data-a="login"${code.length < 6 ? ' disabled' : ''}>${L('Giriş yap', 'Anmelden')}</button><button class="b txt" data-a="lang">${L('Deutsch', 'Türkçe')}</button></div></div>`;
}

/* ---------- Mutfak tableti ---------- */
function vKitchen() {
  const bad = S.products.filter(p => p.status !== 'ok'), cats = [...new Set(S.products.map(p => p.cat))];
  const s = q.trim().toLocaleLowerCase(loc()), fold = x => String(x || '').toLocaleLowerCase(loc());
  const list = S.products.filter(p => s ? fold(p.name + ' ' + p.de).includes(s) : kcat === '!' ? p.status !== 'ok' : !kcat || p.cat === kcat).sort((a, b) => pn(a).localeCompare(pn(b), loc()));
  return `<header class="top"><img src="logo.png" alt="Jovanotti"><b class="sp hm">${L('Mutfak', 'Küche')}</b><span class="sp"></span><button class="b hot" data-a="missing">${L('Listede yok, bildir', 'Nicht in der Liste')}</button>${langBtn()}</header>
<div class="kit"><div class="rail"><button data-a="kcat" data-v="" class="${kcat === '' ? 'on' : ''}">${L('Hepsi', 'Alle')}</button><button data-a="kcat" data-v="!" class="${kcat === '!' ? 'on' : ''}">${L('Eksikler', 'Fehlt')}${bad.length ? `<i>${bad.length}</i>` : ''}</button>${cats.map(c => { const n = bad.filter(p => p.cat === c).length; return `<button data-a="kcat" data-v="${esc(c)}" class="${kcat === c ? 'on' : ''}">${esc(cat(c))}${n ? `<i>${n}</i>` : ''}</button>`; }).join('')}</div>
<div class="shelf"><input id="kq" type="search" placeholder="${L('Ürün ara', 'Produkt suchen')}" aria-label="${L('Ürün ara', 'Produkt suchen')}" value="${esc(q)}">
<div class="grid">${list.map(p => `<div class="t ${p.status}"><button data-a="ksheet" data-id="${p.id}"><b>${esc(pn(p))}</b><span>${p.status === 'ok' ? '' : ST(p.status) + ' · '}${esc(qty(p))}</span></button><div>${p.status === 'out' ? `<button data-one data-a="kin" data-id="${p.id}">${L('Geldi', 'Eingetroffen')}</button>` : `<button data-a="kst" data-id="${p.id}" data-v="${p.status === 'low' ? 'ok' : 'low'}">${p.status === 'low' ? L('Yeterli', 'Reicht') : L('Az kaldı', 'Knapp')}</button><button data-a="kst" data-id="${p.id}" data-v="out">${L('Bitti', 'Aus')}</button>`}</div></div>`).join('')}</div>${list.length ? '' : `<div class="empty"><h2>${kcat === '!' && !s ? L('Eksik yok', 'Nichts fehlt') : L('Ürün bulunamadı', 'Nichts gefunden')}</h2><p>${kcat === '!' && !s ? L('Bir ürün azalınca burada görünür.', 'Knappe Produkte erscheinen hier.') : L('“Listede yok, bildir” ile patrona haber verebilirsin.', 'Mit „Nicht in der Liste“ den Chef informieren.')}</p></div>`}</div></div>`;
}
let K = null;
function sheet(id, type) { K = { id, type: type || 'use', v: '' }; drawSheet(); }
function drawSheet() {
  const p = byId(S.products, K.id); if (!p) return dlg.close();
  const T = [['use', L('Kullandım', 'Verbraucht')], ['in', L('Geldi', 'Eingang')], ['count', L('Sayım', 'Zählung')], ['waste', L('Atıldı', 'Verdorben')]];
  const hint = { use: L('Ne kadar kullanıldı?', 'Wie viel wurde verbraucht?'), in: L('Ne kadar geldi?', 'Wie viel ist gekommen?'), count: L('Rafta şu an ne kadar var?', 'Wie viel ist jetzt da?'), waste: L('Ne kadar atıldı?', 'Wie viel wurde weggeworfen?') };
  open(`<div class="f">${head(pn(p))}<small>${L('Stokta', 'Lagerstand')}: ${esc(qty(p))}</small><div class="seg">${T.map(t => `<button type="button" data-a="ktype" data-v="${t[0]}" class="${t[0] === K.type ? 'on' : ''}">${t[1]}</button>`).join('')}</div><p>${hint[K.type]}</p><div class="val">${esc(K.v || '0')} ${esc(un(p.unit))}</div>${pad(',')}<p class="err" role="alert"></p><button class="b pri" data-a="ksave"${(parseNum(K.v || (K.type === 'count' ? '' : '0')) || 0) > 0 || (K.type === 'count' && K.v !== '') ? '' : ' disabled'}>${L('Kaydet', 'Speichern')}</button></div>`);
}

/* ---------- Patron ve personel ---------- */
const tabs = () => S.me.kind === 'owner' ? [['eksik', L('Eksikler', 'Fehlt')], ['stok', L('Stok', 'Lager')], ['rapor', L('Rapor', 'Bericht')], ['vardiya', L('Vardiya', 'Dienst')], ['menu', L('Menü', 'Karte')], ['ayar', L('Ayarlar', 'Setup')]] : S.me.kind === 'staff' ? [['planim', L('Vardiyam', 'Mein Dienst')], ['isim', L('İşim var', 'Nicht da')]] : [];
function vMain() {
  const open = (S.alerts || []).filter(a => a.state === 'open').length, fresh = S.notifs.filter(n => n.at > (S.me.seen || 0)).length;
  return `<header class="top"><img src="logo.png" alt="Jovanotti"><b class="sp hm">${esc(S.me.name)}</b><span class="sp"></span><button class="b sm${fresh ? ' hot' : ''}" data-a="notifs">${L('Bildirimler', 'Mitteilungen')}${fresh ? ' ' + fresh : ''}</button>${langBtn()}</header>
<nav class="tabs">${tabs().map(t => `<button data-a="tab" data-v="${t[0]}" class="${tab === t[0] ? 'on' : ''}"${tab === t[0] ? ' aria-current="page"' : ''}>${t[1]}${t[0] === 'eksik' && open ? `<span class="n">${open}</span>` : ''}</button>`).join('')}</nav>
<main>${{ eksik: vAlerts, stok: vStock, rapor: vReport, vardiya: vShifts, menu: vMenu, ayar: vSettings, planim: vMine, isim: vBusy }[tab]()}</main>`;
}
function vAlerts() {
  const l = S.alerts.slice().sort((a, b) => (a.state === 'ordered') - (b.state === 'ordered') || (a.status === 'low') - (b.status === 'low') || b.at - a.at);
  const out = l.filter(a => a.status === 'out' && a.state === 'open').length, low = l.filter(a => a.status === 'low' && a.state === 'open').length, ord = l.filter(a => a.state === 'ordered').length;
  return `<div class="hero"><h1>${l.length ? L('Mutfakta eksik olanlar', 'Das fehlt in der Küche') : L('Mutfakta eksik yok', 'In der Küche fehlt nichts')}</h1><div class="kp"><div><b>${out}</b><small>${L('bitti', 'aus')}</small></div><div><b>${low}</b><small>${L('az kaldı', 'wird knapp')}</small></div><div><b>${ord}</b><small>${L('sipariş verildi', 'bestellt')}</small></div></div></div>
${l.length ? `<div class="r"><button class="b pri" data-a="shop">${L('Alışveriş listesi', 'Einkaufsliste')}</button></div><div class="list">${l.map(a => { const p = byId(S.products, a.productId); return `<div class="row"><div><b>${esc(p ? pn(p) : a.name)}</b><small>${esc(when(a.at))} · ${esc(a.by)}${a.note ? ' · ' + esc(a.note) : ''}${p && p.supplier ? ' · ' + esc(p.supplier) : ''}</small></div><span class="tag ${a.status}">${ST(a.status)}</span>${a.state === 'ordered' ? `<span class="tag">${L('Sipariş verildi', 'Bestellt')}</span>` : `<button class="b sm" data-a="al" data-id="${a.id}" data-v="ordered">${L('Sipariş verdim', 'Bestellt')}</button>`}<button class="b sm" data-a="${p ? 'came' : 'al'}" data-id="${p ? p.id : a.id}" data-v="done">${L('Geldi', 'Da')}</button></div>`; }).join('')}</div>` : `<div class="empty"><p>${L('Mutfak bir ürünü “Az kaldı” ya da “Bitti” işaretleyince burada görünür ve telefonuna bildirim gelir.', 'Sobald die Küche etwas meldet, erscheint es hier und als Mitteilung am Handy.')}</p></div>`}`;
}
const vMenu = () => MENU_IN ? '' : `<h1>${L('Menü yönetimi', 'Speisekarte verwalten')}</h1><p>${L('Yemekler, fiyatlar, fotoğraflar ve seçenekler menü panelinden değişir. Panel kendi şifreni sorar.', 'Gerichte, Preise, Fotos und Auswahl werden im Menü-Panel geändert. Es fragt nach deinem eigenen Passwort.')}</p><div class="r"><a class="b hot lk" target="_blank" rel="noopener" href="${esc(MENU.href)}">${L('Menü panelini aç', 'Menü-Panel öffnen')}</a><a class="b lk" target="_blank" rel="noopener" href="${esc(new URL('../', MENU).href)}">${L('Misafir menüsünü gör', 'Gästekarte ansehen')}</a></div>`;
/* Çerçeve bir kez kurulur ve sekme değişince yalnızca gizlenir; kaydedilmemiş fiyatlar kaybolmaz. */
function menuFrame() {
  let f = $('#menuframe'); const on = MENU_IN && view === 'app' && S.me.kind === 'owner' && tab === 'menu';
  document.body.classList.toggle('menu-on', on);
  if (!on) { if (f) f.hidden = true; return; }
  if (!f) { f = document.createElement('iframe'); f.id = 'menuframe'; f.title = 'Menü paneli'; f.src = MENU.href; app.after(f); }
  f.hidden = false; f.style.setProperty('--hd', Math.round(f.getBoundingClientRect().top + scrollY) + 'px');
}
function vStock() {
  const s = q.trim().toLocaleLowerCase(loc()), l = S.products.filter(p => (stockF === 'all' || p.status !== 'ok') && (!s || (p.name + ' ' + p.de + ' ' + p.supplier).toLocaleLowerCase(loc()).includes(s))), cats = [...new Set(l.map(p => p.cat))];
  const val = S.products.reduce((n, p) => n + (p.qty || 0) * (p.price || 0), 0);
  return `<div class="r"><h1 class="sp">${L('Ne var, ne yok', 'Lagerstand')}</h1><button class="b pri" data-a="pedit">${L('Ürün ekle', 'Produkt hinzufügen')}</button></div>${val ? `<p>${L('Stok değeri', 'Lagerwert')}: <b>${E(val)}</b></p>` : ''}
<div class="r"><div class="sp"><input id="sq" type="search" placeholder="${L('Ürün ya da tedarikçi ara', 'Produkt oder Lieferant suchen')}" aria-label="${L('Ara', 'Suchen')}" value="${esc(q)}"></div><div class="seg"><button data-a="sf" data-v="all" class="${stockF === 'all' ? 'on' : ''}">${L('Hepsi', 'Alle')}</button><button data-a="sf" data-v="bad" class="${stockF === 'bad' ? 'on' : ''}">${L('Eksikler', 'Fehlt')}</button></div></div>
${cats.map(c => `<section><h2 style="margin-bottom:8px">${esc(cat(c))}</h2><div class="list">${l.filter(p => p.cat === c).map(p => `<button class="row" data-a="pview" data-id="${p.id}"><span class="g"><b>${esc(pn(p))}</b>${p.min ? `<small>${L('En az', 'Mindestens')} ${N(p.min)} ${esc(un(p.unit))}</small>` : ''}</span><span>${esc(qty(p))}</span><span class="tag ${p.status}">${ST(p.status)}</span></button>`).join('')}</div></section>`).join('') || `<div class="empty"><p>${L('Aramaya uyan ürün yok.', 'Kein passendes Produkt.')}</p></div>`}`;
}
function bins(r) { const d = R.daily[r.id] || {}, n = Math.round((R.to - R.from) / C.DAY), a = C.localDate(R.from), step = Math.ceil(n / 30), out = []; for (let i = 0; i < n; i += step) { let v = 0; for (let j = i; j < Math.min(n, i + step); j++) v += d[C.addDays(a, j)] || 0; out.push([C.addDays(a, i), v]); } return out; }
function spark(r, big) { const b = bins(r), m = Math.max(...b.map(x => x[1])) || 1; return `<div class="sk${big ? ' big' : ''}" role="img" aria-label="${L('Günlük kullanım', 'Täglicher Verbrauch')}">${b.map(x => `<i style="height:${Math.round(x[1] / m * 100)}%" title="${dm(x[0])} ${N(x[1])} ${esc(un(r.unit))}"></i>`).join('')}</div>`; }
const repRows = () => R.rows.filter(r => r.used || r.waste || r.came || r.outs).sort((a, b) => b.used * b.price - a.used * a.price || b.used - a.used);
function vReport() {
  const seg = `<div class="seg">${[[7, L('7 gün', '7 Tage')], [30, L('30 gün', '30 Tage')], [90, L('90 gün', '90 Tage')], ['x', L('Tarih seç', 'Zeitraum')]].map(p => `<button data-a="period" data-v="${p[0]}" class="${period === p[0] ? 'on' : ''}">${p[1]}</button>`).join('')}</div>`;
  if (!R) return `<h1>${L('Kullanım raporu', 'Verbrauch')}</h1>${seg}<p>${L('Yükleniyor', 'Lädt')}</p>`;
  const l = repRows(), cost = l.reduce((n, r) => n + r.used * r.price, 0), prev = R.rows.reduce((n, r) => n + r.prev * r.price, 0), waste = l.reduce((n, r) => n + r.waste * r.price, 0), outs = l.reduce((n, r) => n + r.outs, 0), days = (Math.min(R.to, Date.now()) - R.from) / C.DAY;
  const a = C.localDate(R.from), b = C.localDate(R.to - 1), ch = prev ? Math.round((cost - prev) / prev * 100) : null;
  return `<div class="r"><h1 class="sp">${L('Kullanım raporu', 'Verbrauch')}</h1><button class="b" data-a="copyrep">${L('Kopyala', 'Kopieren')}</button>${DEMO ? '' : `<button class="b" data-a="csv">${L('Excel dosyası (CSV)', 'Excel-Datei (CSV)')}</button>`}</div>${seg}${period === 'x' ? `<div class="two"><label>${L('Başlangıç', 'Von')}<input type="date" id="rf" value="${a}"></label><label>${L('Bitiş', 'Bis')}<input type="date" id="rt" value="${b}"></label></div>` : ''}
<div class="hero"><p>${dm(a)} – ${dm(b)}</p><div class="kp"><div><b>${E(cost)}</b><small>${L('kullanılan malzeme', 'verbrauchte Ware')}${ch == null ? '' : ` (${ch > 0 ? '+' : ''}${N(ch)}%, ${L('önceki döneme göre', 'zum Zeitraum davor')})`}</small></div><div><b>${E(waste)}</b><small>${L('atılan malzeme', 'weggeworfen')}</small></div><div><b>${outs}</b><small>${L('kez ürün bitti', 'mal war etwas aus')}</small></div></div></div>
${l.length ? `<div class="list">${l.map(r => { const left = r.used > 0 && r.qty != null ? r.qty / (r.used / Math.max(1, days)) : null; return `<button class="row rp" data-a="pview" data-id="${r.id}"><span><b>${esc(pn(r))}</b><small>${r.price ? E(r.used * r.price) : L('fiyat girilmemiş', 'kein Preis')}</small></span><span><b>${N(r.used)} ${esc(un(r.unit))}</b><small>${L('önceki', 'davor')} ${N(r.prev)}</small></span>${spark(r)}<span><b style="font-weight:600">${left == null ? L('Stok belirsiz', 'Bestand offen') : left < 1 ? L('Bugün biter', 'Reicht heute nicht') : `${N(Math.floor(left))} ${L('gün yeter', 'Tage reichen')}`}</b><small>${[r.waste ? N(r.waste) + ' ' + L('atıldı', 'verdorben') : '', r.outs ? r.outs + '× ' + L('bitti', 'aus') : ''].filter(Boolean).join(' · ')}</small></span></button>`; }).join('')}</div><small>${L('Sayımda eksik çıkan miktar da kullanım sayılır. Çubuklar o ürünün günlük kullanımını gösterir.', 'Fehlmengen bei der Zählung gelten als Verbrauch. Balken zeigen den täglichen Verbrauch.')}</small>` : `<div class="empty"><h2>${L('Bu dönemde kayıt yok', 'Keine Einträge')}</h2><p>${L('Mutfak kullanım, gelen mal ya da sayım girdikçe rapor dolar.', 'Der Bericht füllt sich mit den Einträgen der Küche.')}</p></div>`}`;
}

/* ---------- Vardiya ---------- */
const staff = () => (S.users || []).filter(u => u.kind === 'staff' && u.active !== false);
const uname = id => (byId(S.users, id) || { name: L('Silinmiş kişi', 'Gelöscht') }).name;
const weekNav = () => `<div class="r"><button class="b sm" data-a="wk" data-v="-7" aria-label="${L('Önceki hafta', 'Vorige Woche')}">‹</button><b>${dm(wk)} – ${dm(C.addDays(wk, 6))}</b><button class="b sm" data-a="wk" data-v="7" aria-label="${L('Sonraki hafta', 'Nächste Woche')}">›</button>${wk === C.monday(C.localDate()) ? '' : `<button class="b sm" data-a="wk" data-v="0">${L('Bu hafta', 'Diese Woche')}</button>`}</div>`;
const bText = b => (b.from ? b.from + '–' + b.to : L('tüm gün', 'ganztägig')) + (b.note ? ' (' + b.note + ')' : '');
const sorted = l => l.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : a.role.localeCompare(b.role));
function vShifts() {
  if (!W) return `<h1>${L('Vardiya planı', 'Dienstplan')}</h1>${weekNav()}<p>${online ? L('Yükleniyor', 'Lädt') : errText('net')}</p>`;
  const full = sorted(W.shifts), areas = [...new Set(full.map(s => s.role).concat('Mutfak', 'Salon'))]; if (!areas.includes(area)) area = '';
  const sh = full.filter(s => !area || s.role === area), people = staff().filter(u => !area || u.roles.includes(area) || sh.some(s => s.staffId === u.id)), all = W.shifts.concat(W.around || []), miss = sh.filter(s => !s.staffId).length, pub = W.week && W.week.published, today = C.localDate();
  const warn = s => { if (!s.staffId) return []; const u = byId(S.users, s.staffId); return u ? C.blockers(u, s, all, S.busy, S.settings) : []; };
  return `<div class="r"><h1 class="sp">${L('Vardiya planı', 'Dienstplan')}</h1>${full.length ? `<span class="tag${pub ? '' : ' low'}">${pub ? L('Personel görüyor', 'Veröffentlicht') : L('Taslak', 'Entwurf')}</span>` : ''}</div>${weekNav()}
${staff().length ? '' : `<div class="hero"><h2>${L('Önce personeli ekle', 'Zuerst Personal anlegen')}</h2><p>${L('Herkese görevini ve haftalık saatini gir. Program kişiye özel giriş kodu verir.', 'Funktion und Wochenstunden eingeben. Jede Person bekommt einen eigenen Code.')}</p><div><button class="b hot" data-a="uedit" data-kind="staff">${L('Personel ekle', 'Person hinzufügen')}</button></div></div>`}
<div class="r"><button class="b hot" data-a="auto"${staff().length ? '' : ' disabled'}>${L('Otomatik ata', 'Automatisch einteilen')}</button>${full.length ? `<button class="b pri" data-a="pub" data-v="${pub ? '' : 1}">${pub ? L('Yayından kaldır', 'Zurückziehen') : L('Yayınla ve haber ver', 'Veröffentlichen')}</button><button class="b" data-a="unassign">${L('Atamaları boşalt', 'Einteilung leeren')}</button><button class="b" data-a="wclear">${L('Haftayı sil', 'Woche löschen')}</button><button class="b" data-a="shareplan">${L('Planı paylaş', 'Plan teilen')}</button>${DEMO ? '' : `<button class="b" data-a="print">${L('Yazdır', 'Drucken')}</button>`}` : `<button class="b" data-a="make">${L('Boş hafta oluştur', 'Leere Woche anlegen')}</button><button class="b" data-a="wcopy">${L('Geçen haftayı kopyala', 'Vorwoche kopieren')}</button>`}<button class="b" data-a="month">${L('Aylık saatler', 'Monatsstunden')}</button></div>
<div class="seg">${['', ...areas].map(r => { const n = full.filter(s => !s.staffId && (!r || s.role === r)).length; return `<button data-a="area" data-v="${esc(r)}" class="${area === r ? 'on' : ''}">${r ? esc(rol(r)) : L('Tüm ekip', 'Alle')}${n && r ? `<span class="n" style="margin-left:8px">${n}</span>` : ''}</button>`; }).join('')}</div>
${people.length ? `<div class="seg"><button data-a="byp" data-v="" class="${byP ? '' : 'on'}">${L('Güne göre', 'Nach Tag')}</button><button data-a="byp" data-v="1" class="${byP ? 'on' : ''}">${L('Kişiye göre', 'Nach Person')}</button></div>` : ''}
${full.length ? `<p>${miss ? `<b>${miss} ${L('vardiya boş.', 'Dienste offen.')}</b> ` : L('Bütün vardiyalar dolu. ', 'Alle Dienste besetzt. ')}${L('Kişi seçmek için vardiyaya dokun.', 'Zum Einteilen auf einen Dienst tippen.')}</p>` : `<p>${L('Bu hafta için plan yok. “Otomatik ata” haftayı ayarlardaki vardiya saatlerine göre kurar ve müsait personeli yerleştirir.', 'Noch kein Plan. „Automatisch einteilen“ legt die Woche nach den Schichtzeiten an und teilt verfügbares Personal ein.')}</p>`}
${byP && people.length ? vMatrix(sh, people, warn, today) : `<div class="wk">${DN().map((n, i) => { const d = C.addDays(wk, i), l = sh.filter(s => s.date === d), o = S.settings.open[i], away = S.busy.filter(b => b.date ? b.date === d : b.weekday === i);
    return `<section class="d${d === today ? ' now' : ''}"><header><b>${n} ${dm(d)}</b><small>${o ? o[0] + '–' + o[1] : L('Kapalı', 'Ruhetag')}</small></header>${l.map(s => { const w = warn(s); return `<button class="s${s.staffId ? w.length ? ' warn' : '' : ' no'}" data-a="pick" data-id="${s.id}"><small>${s.start}–${s.end} · ${esc(rol(s.role))}</small><b>${s.staffId ? esc(uname(s.staffId)) : L('Boş', 'Offen')}${w.length ? `<small>${esc(why(w))}</small>` : ''}</b></button>`; }).join('')}${away.length ? `<div class="away">${L('İşi olan', 'Nicht da')}: ${away.map(b => esc(uname(b.userId)) + ' ' + esc(bText(b))).join(', ')}</div>` : ''}<button class="b txt" data-a="sedit" data-d="${d}">${L('Vardiya ekle', 'Dienst hinzufügen')}</button></section>`; }).join('')}</div>`}
${people.length && sh.length ? `<section><h2 style="margin-bottom:8px">${L('Haftalık saatler', 'Wochenstunden')}</h2><div class="list" style="padding:8px 0">${people.map(u => { const h = W.shifts.filter(s => s.staffId === u.id).reduce((n, s) => n + C.hours(s), 0); return `<div class="hr"><b>${esc(u.name)}</b><div class="bar"><i class="${h > u.maxHours ? 'x' : ''}" style="width:${Math.min(100, h / u.maxHours * 100)}%"></i></div><span>${N(h)} / ${N(u.maxHours)} ${L('sa', 'Std')}</span></div>`; }).join('')}</div></section>` : ''}`;
}
const awayOn = (u, d) => S.busy.filter(b => b.userId === u && (b.date ? b.date === d : b.weekday === C.weekday(d)));
function vMatrix(sh, people, warn, today) {
  const D = DN(), days = D.map((_, i) => C.addDays(wk, i)), open = sh.filter(s => !s.staffId);
  const chip = s => { const w = warn(s); return `<button class="c${s.staffId ? w.length ? ' warn' : s.role === 'Salon' ? ' hall' : '' : ' no'}" data-a="pick" data-id="${s.id}"${w.length ? ` title="${esc(why(w))}"` : ''}><b>${s.start}–${s.end}</b><small>${esc(rol(s.role))}${w.length ? ' · ' + esc(why(w)) : ''}</small></button>`; };
  return `<div class="mx"><table><thead><tr><th>${L('Kişi', 'Person')}</th>${days.map((d, i) => `<th class="${d === today ? 'now' : ''}">${D[i]} ${dm(d)}</th>`).join('')}</tr></thead><tbody>${open.length ? `<tr><th>${L('Boş', 'Offen')}<small>${open.length} ${L('vardiya', 'Dienste')}</small></th>${days.map(d => `<td>${open.filter(s => s.date === d).map(chip).join('')}</td>`).join('')}</tr>` : ''}${people.map(u => { const mine = W.shifts.filter(s => s.staffId === u.id); return `<tr><th>${esc(u.name)}<small>${N(mine.reduce((n, s) => n + C.hours(s), 0))} / ${N(u.maxHours)} ${L('sa', 'Std')}</small></th>${days.map((d, i) => { const l = mine.filter(s => s.date === d), aw = awayOn(u.id, d); return `<td class="${aw.length ? 'aw' : ''}">${l.map(chip).join('')}${aw.map(b => `<small>${L('işi var', 'nicht da')}: ${esc(bText(b))}</small>`).join('')}${l.length ? '' : `<button class="c add" data-a="cell" data-u="${u.id}" data-d="${d}" aria-label="${esc(u.name)}, ${D[i]}: ${L('vardiya ver', 'einteilen')}">+</button>`}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div>`;
}
function cellDlg(uid, d) {
  const u = byId(S.users, uid), all = W.shifts.concat(W.around || []), l = sorted(W.shifts.filter(s => s.date === d)).map(s => ({ s, w: C.blockers(u, s, all, S.busy, S.settings) })).sort((a, b) => !!a.s.staffId - !!b.s.staffId || a.w.length - b.w.length);
  open(`<div class="f">${head(u.name + ' · ' + DN()[C.weekday(d)] + ' ' + dm(d))}<div class="list">${l.map(x => `<button class="row" data-a="put" data-id="${x.s.id}" data-u="${uid}"><span class="g"><b>${x.s.start}–${x.s.end} · ${esc(rol(x.s.role))}</b><small>${x.s.staffId ? L('Şu an: ', 'Derzeit: ') + esc(uname(x.s.staffId)) : L('Boş', 'Offen')}${x.w.length ? ' · ' + esc(why(x.w)) : ''}</small></span>${x.w.length ? `<span class="tag low">${L('Yine de ata', 'Trotzdem')}</span>` : ''}</button>`).join('')}</div>${l.length ? '' : `<p>${L('Bu gün için vardiya yok.', 'Keine Dienste an diesem Tag.')}</p>`}<p class="err" role="alert"></p><button class="b" data-a="sedit" data-d="${d}" data-u="${uid}">${L('Bu kişiye yeni vardiya yaz', 'Neuen Dienst für diese Person')}</button></div>`);
}
function planText() { const D = DN(), sh = sorted(W.shifts).filter(s => !area || s.role === area); return L('Vardiya planı ', 'Dienstplan ') + (area ? rol(area) + ' ' : '') + dm(wk) + ' – ' + dm(C.addDays(wk, 6)) + '\n\n' + D.map((n, i) => { const d = C.addDays(wk, i), l = sh.filter(s => s.date === d); return `*${n} ${dm(d)}*\n` + (l.length ? l.map(s => `${s.start}–${s.end} ${rol(s.role)}: ${s.staffId ? uname(s.staffId) : L('BOŞ', 'OFFEN')}`).join('\n') : L('Kapalı', 'Ruhetag')); }).join('\n\n'); }
const shareDlg = (t, x) => open(`<div class="f">${head(t)}<pre style="white-space:pre-wrap;font:inherit;margin:0">${esc(x)}</pre><div class="r"><button class="b pri" data-a="copy" data-t="${esc(x)}">${L('Kopyala', 'Kopieren')}</button><a class="b" style="text-decoration:none;color:inherit;display:inline-grid;place-items:center" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(x)}">WhatsApp</a></div></div>`);
async function monthDlg(ym) {
  const [y, m] = ym.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), mv = k => new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  try {
    const { shifts } = await raw('hours', { from: ym + '-01', to: ym + '-' + String(last).padStart(2, '0') }), t = {};
    for (const s of shifts) if (s.staffId) { const r = t[s.staffId] = t[s.staffId] || { h: 0, d: new Set(), n: 0 }; r.h += C.hours(s); r.n++; r.d.add(s.date); }
    const l = [...new Set([...staff().map(u => u.id), ...Object.keys(t)])].map(id => ({ id, r: t[id] || { h: 0, d: new Set(), n: 0 } })).sort((a, b) => b.r.h - a.r.h);
    open(`<div class="f">${head(L('Aylık saatler', 'Monatsstunden'))}<div class="r"><button class="b sm" data-a="month" data-v="${mv(-1)}" aria-label="${L('Önceki ay', 'Voriger Monat')}">‹</button><b>${new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(loc(), { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><button class="b sm" data-a="month" data-v="${mv(1)}" aria-label="${L('Sonraki ay', 'Nächster Monat')}">›</button></div><div class="list">${l.map(x => `<div class="row"><div><b>${esc(uname(x.id))}</b><small>${x.r.d.size} ${L('gün', 'Tage')} · ${x.r.n} ${L('vardiya', 'Dienste')}</small></div><b>${N(x.r.h)} ${L('saat', 'Std')}</b></div>`).join('')}</div><small>${L('Plandaki saatlerdir, gerçek giriş ve çıkış saati değildir. Molalar düşülmez.', 'Geplante Stunden, keine erfasste Arbeitszeit. Pausen sind nicht abgezogen.')}</small></div>`);
  } catch (e) { toast(errText(e.code)); }
}
function pickDlg(id) {
  const s = byId(W.shifts, id); if (!s) return; const all = W.shifts.concat(W.around || []);
  const l = staff().map(u => ({ u, w: C.blockers(u, s, all, S.busy, S.settings), h: W.shifts.filter(x => x.staffId === u.id && x.id !== s.id).reduce((n, x) => n + C.hours(x), 0) })).sort((a, b) => a.w.length - b.w.length || a.h - b.h);
  open(`<div class="f">${head(DN()[C.weekday(s.date)] + ' ' + dm(s.date) + ' ' + s.start + '–' + s.end)}<p>${esc(s.name)} · ${esc(rol(s.role))}</p><div class="list">${l.map(x => `<button class="row" data-a="put" data-id="${s.id}" data-u="${x.u.id}"><span class="g"><b>${esc(x.u.name)}</b><small>${x.w.length ? esc(why(x.w)) : L('Müsait', 'Verfügbar')} · ${L('bu hafta', 'diese Woche')} ${N(x.h)} ${L('sa', 'Std')}</small></span>${s.staffId === x.u.id ? `<span class="tag">${L('Seçili', 'Gewählt')}</span>` : x.w.length ? `<span class="tag low">${L('Yine de ata', 'Trotzdem')}</span>` : ''}</button>`).join('') || `<div class="row">${L('Henüz personel yok.', 'Noch kein Personal.')}</div>`}</div><p class="err" role="alert"></p><div class="r">${s.staffId ? `<button class="b" data-a="put" data-id="${s.id}" data-u="">${L('Boşalt', 'Freigeben')}</button>` : ''}<button class="b" data-a="sedit" data-id="${s.id}">${L('Saati değiştir', 'Zeit ändern')}</button><button class="b" data-a="sdel" data-id="${s.id}">${L('Vardiyayı sil', 'Dienst löschen')}</button></div></div>`);
}
async function auto() {
  try {
    if (!W.shifts.length) { await raw('weekMake', { monday: wk }); await loadWeek(); }
    const part = W.shifts.filter(s => !area || s.role === area), rest = W.shifts.filter(s => area && s.role !== area);
    const r = C.autoAssign(part, rest.concat(W.around || []), staff(), S.busy, S.settings), old = new Map(W.shifts.map(s => [s.id, s.staffId]));
    const undo = W.shifts.map(s => ({ id: s.id, staffId: s.staffId })), list = r.shifts.filter(s => s.staffId !== old.get(s.id)).map(s => ({ id: s.id, staffId: s.staffId }));
    if (list.length) await raw('assign', { list }); await load();
    toast(r.missing ? L(`${list.length} vardiya dolduruldu, ${r.missing} tanesine uygun kişi yok.`, `${list.length} Dienste besetzt, für ${r.missing} ist niemand verfügbar.`) : L('Bütün vardiyalar dolu.', 'Alle Dienste besetzt.'), list.length ? [L('Geri al', 'Rückgängig'), () => save('assign', { list: undo })] : null);
  } catch (e) { toast(errText(e.code)); load(); }
}

/* ---------- Personel ekranı ---------- */
function vMine() {
  const pub = W && W.week && W.week.published, sh = W ? sorted(W.shifts) : [], mine = sh.filter(s => s.staffId === S.me.id), today = C.localDate();
  return `<h1>${L('Merhaba', 'Hallo')} ${esc(S.me.name)}</h1>${weekNav()}${pub ? `<div class="hero"><div class="kp"><div><b>${mine.length}</b><small>${L('vardiya', 'Dienste')}</small></div><div><b>${N(mine.reduce((n, s) => n + C.hours(s), 0))}</b><small>${L('saat', 'Stunden')}</small></div></div></div><div class="seg"><button data-a="team" data-v="" class="${team ? '' : 'on'}">${L('Benim', 'Meine')}</button><button data-a="team" data-v="1" class="${team ? 'on' : ''}">${L('Bütün ekip', 'Ganzes Team')}</button></div>
<div class="wk">${DN().map((n, i) => { const d = C.addDays(wk, i), l = (team ? sh : mine).filter(s => s.date === d); return `<section class="d${d === today ? ' now' : ''}"><header><b>${n} ${dm(d)}</b>${l.length ? '' : `<small>${L('Boş', 'Frei')}</small>`}</header>${l.map(s => `<div class="s${s.staffId === S.me.id ? ' me' : ''}"><small>${s.start}–${s.end}</small><b>${esc(team ? s.staffId ? uname(s.staffId) : L('Boş', 'Offen') : rol(s.role))}</b></div>`).join('')}</section>`; }).join('')}</div>` : `<div class="empty"><h2>${L('Plan henüz yayınlanmadı', 'Plan ist noch nicht da')}</h2><p>${L('Yayınlanınca bildirim alırsın. Çalışamayacağın günleri şimdiden “İşim var” bölümüne yaz.', 'Du bekommst eine Mitteilung. Trag unter „Nicht da“ ein, wann du nicht kannst.')}</p></div>`}`;
}
const busyList = l => l.slice().sort((a, b) => (a.date || '0' + a.weekday).localeCompare(b.date || '0' + b.weekday)).map(b => `<div class="row"><div><b>${b.date ? DN()[C.weekday(b.date)] + ' ' + dm(b.date) : L('Her ', 'Jeden ') + DN()[b.weekday]}</b><small>${esc(bText(b))}</small></div><button class="b sm" data-a="bdel" data-id="${b.id}">${L('Sil', 'Löschen')}</button></div>`).join('');
const live = b => !b.date || b.date >= C.localDate();
function calendar(uid, busy) {
  const m = C.monday(C.localDate()), t = C.localDate();
  return `<div class="days">${DN().map(n => `<small style="text-align:center">${n}</small>`).join('')}${Array.from({ length: 28 }, (_, i) => { const d = C.addDays(m, i), b = busy.filter(x => x.date ? x.date === d : x.weekday === i % 7), full = b.some(x => !x.from); return `<button type="button" data-a="bday" data-d="${d}" data-u="${uid}" class="${full ? 'x' : b.length ? 'p' : ''}"${d < t ? ' disabled style="opacity:.4"' : ''}><b>${+d.slice(8)}</b><small>${full ? L('işim var', 'nicht da') : b.length ? b[0].from : ''}</small></button>`; }).join('')}</div>`;
}
function vBusy() { const l = S.busy.filter(live); return `<h1>${L('Hangi gün işin var?', 'Wann kannst du nicht?')}</h1><p>${L('Çalışamayacağın güne dokun. Boş bıraktığın günlerde müsait sayılırsın.', 'Tippe auf die Tage, an denen du nicht kannst. An allen anderen giltst du als verfügbar.')}</p>${calendar(S.me.id, S.busy)}${l.length ? `<div class="list">${busyList(l)}</div>` : ''}`; }
function busyDlg(d, u) {
  const n = DN()[C.weekday(d)];
  open(`<form data-f="busy" data-d="${d}" data-u="${u}">${head(n + ' ' + dm(d))}<div class="list">${busyList(S.busy.filter(b => b.userId === u && (b.date ? b.date === d : b.weekday === C.weekday(d))))}</div><label class="chk"><input type="checkbox" name="all" checked data-a="ball">${L('Bütün gün işi var', 'Den ganzen Tag nicht verfügbar')}</label><div class="two" id="hrs" hidden><label>${L('Başlangıç', 'Von')}<input type="time" name="from" value="08:00"></label><label>${L('Bitiş', 'Bis')}<input type="time" name="to" value="14:00"></label></div><label class="chk"><input type="checkbox" name="rep">${L('Her hafta ' + n + ' günü tekrar etsin', 'Jede Woche am ' + n)}</label><label>${L('Not (isteğe bağlı)', 'Notiz (optional)')}<input name="note" maxlength="80"></label><p class="err" role="alert"></p><button class="b pri">${L('Kaydet', 'Speichern')}</button></form>`);
}

/* ---------- Ayarlar ---------- */
const canPush = () => !DEMO && 'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis;
const KIND = k => ({ owner: L('Patron', 'Chef'), kitchen: L('Tablet', 'Tablet'), staff: L('Personel', 'Personal') })[k];
function vSettings() {
  const D = DN(), s = S.settings, dd = t => t.days.length === 7 ? L('her gün', 'täglich') : t.days.slice().sort().map(d => D[d]).join(', ');
  return `<h1>${L('Ayarlar', 'Einstellungen')}</h1>
<section><div class="r" style="margin-bottom:8px"><h2 class="sp">${L('Ekip ve giriş kodları', 'Team und Zugangscodes')}</h2><button class="b sm pri" data-a="uedit" data-kind="staff">${L('Personel ekle', 'Person hinzufügen')}</button><button class="b sm" data-a="uedit" data-kind="owner">${L('Patron ekle', 'Chef hinzufügen')}</button></div><div class="list">${S.users.map(u => `<button class="row" data-a="uedit" data-id="${u.id}"><span class="g"><b>${esc(u.name)}</b><small>${KIND(u.kind)}${u.kind === 'staff' ? ' · ' + esc(u.roles.map(rol).join(', ') || L('görev seçilmemiş', 'keine Funktion')) + ' · ' + N(u.maxHours) + ' ' + L('sa/hafta', 'Std/Woche') : ''}</small></span>${u.active === false ? `<span class="tag">${L('Pasif', 'Inaktiv')}</span>` : ''}</button>`).join('')}</div></section>
<section><div class="r" style="margin-bottom:8px"><h2 class="sp">${L('Vardiya saatleri', 'Schichtzeiten')}</h2><button class="b sm pri" data-a="tedit">${L('Vardiya saati ekle', 'Schicht hinzufügen')}</button></div><div class="list">${S.tpls.map(t => `<button class="row" data-a="tedit" data-id="${t.id}"><span class="g"><b>${esc(t.name)}</b><small>${esc(dd(t))}</small></span><span>${t.start}–${t.end}</span><span class="tag">${t.count} ${L('kişi', 'Pers.')} · ${esc(rol(t.role))}</span></button>`).join('') || `<div class="row">${L('Henüz vardiya saati yok.', 'Noch keine Schichten.')}</div>`}</div></section>
<form data-f="settings" style="display:grid;gap:12px"><h2>${L('Açılış saatleri ve kurallar', 'Öffnungszeiten und Regeln')}</h2><div class="list">${D.map((n, i) => { const o = s.open[i]; return `<div class="row"><label class="chk" style="flex:1 1 110px"><input type="checkbox" id="o${i}" ${o ? 'checked' : ''}>${n}</label><div class="two" style="flex:2 1 220px"><input type="time" id="of${i}" aria-label="${n} ${L('açılış', 'von')}" value="${o ? o[0] : '11:00'}"><input type="time" id="ot${i}" aria-label="${n} ${L('kapanış', 'bis')}" value="${o ? o[1] : '21:00'}"></div></div>`; }).join('')}</div><div class="two"><label>${L('İki iş günü arası dinlenme (saat)', 'Ruhezeit zwischen Tagen (Std)')}<input id="rest" inputmode="decimal" value="${s.rest}"></label><label>${L('Günde en fazla (saat)', 'Höchstens pro Tag (Std)')}<input id="dayMax" inputmode="decimal" value="${s.dayMax}"></label></div><div><button class="b pri">${L('Saatleri kaydet', 'Zeiten speichern')}</button></div></form>
<section style="display:grid;gap:10px"><h2>${L('Bu cihaz', 'Dieses Gerät')}</h2><div class="r">${DEMO ? '' : `<button class="b" data-a="logout">${L('Çıkış yap', 'Abmelden')}</button>`}<button class="b" data-a="notifs">${L('Bildirim ayarı', 'Mitteilungen')}</button></div></section>`;
}
const field = (id, label, v, x = '') => `<label>${label}<input id="${id}" name="${id}" value="${esc(v)}" ${x}></label>`;
function userDlg(id, kind) {
  const u = byId(S.users, id) || { kind, name: '', roles: [], maxHours: 40, maxDays: 5 }, st = u.kind === 'staff';
  open(`<form data-f="user" data-id="${id || ''}" data-kind="${u.kind}">${head(id ? u.name : kind === 'owner' ? L('Patron ekle', 'Chef hinzufügen') : L('Personel ekle', 'Person hinzufügen'))}${field('u-name', L('Ad', 'Name'), u.name, 'required maxlength="50"')}${st ? `<div><b>${L('Görevi', 'Funktion')}</b><div class="r">${roles().map(r => `<label class="chk"><input type="checkbox" name="role" value="${esc(r)}"${u.roles.includes(r) ? ' checked' : ''}>${esc(rol(r))}</label>`).join('')}</div></div><div class="two">${field('u-h', L('Haftada en fazla saat', 'Max. Std/Woche'), u.maxHours, 'inputmode="decimal"')}${field('u-d', L('Haftada en fazla gün', 'Max. Tage/Woche'), u.maxDays, 'inputmode="numeric"')}</div>` : ''}${id && u.id !== S.me.id ? `<label class="chk"><input type="checkbox" name="active"${u.active === false ? '' : ' checked'}>${L('Aktif', 'Aktiv')}</label>` : ''}<p class="err" role="alert"></p><button class="b pri">${L('Kaydet', 'Speichern')}</button>${id ? `<div class="r"><button type="button" class="b" data-a="newcode" data-id="${id}">${L('Yeni giriş kodu ver', 'Neuer Zugangscode')}</button>${u.id !== S.me.id && u.kind !== 'kitchen' ? `<button type="button" class="b" data-a="udel" data-id="${id}">${L('Kişiyi sil', 'Person löschen')}</button>` : ''}</div>${st ? `<div style="display:grid;gap:8px"><b>${L('İşi olduğu günler', 'Nicht verfügbar')}</b>${calendar(id, S.busy.filter(b => b.userId === id))}</div>` : ''}` : ''}</form>`);
}
function codeDlg(name, c) { const url = location.origin; open(`<div class="f">${head(L('Giriş kodu', 'Zugangscode') + ': ' + name)}<div class="code">${esc(c)}</div><p>${L('Bu kod bir daha gösterilmez. Kaybolursa yenisini verebilirsin.', 'Der Code wird nur einmal angezeigt. Bei Verlust einfach einen neuen vergeben.')}</p><button class="b pri" data-a="copy" data-t="${esc(DEMO ? c : url + '\n' + L('Giriş kodun', 'Dein Code') + ': ' + c)}">${DEMO ? L('Kodu kopyala', 'Code kopieren') : L('Adres ve kodu kopyala', 'Adresse und Code kopieren')}</button></div>`); }
function prodDlg(id) {
  const p = byId(S.products, id) || { name: '', de: '', cat: 'Diğer', unit: 'kg', min: '', price: '', supplier: '' }, cats = [...new Set([...S.products.map(x => x.cat), 'Diğer'])];
  open(`<form data-f="product" data-id="${id || ''}">${head(id ? L('Ürünü düzenle', 'Produkt bearbeiten') : L('Ürün ekle', 'Produkt hinzufügen'))}<div class="two">${field('p-name', L('Ad', 'Name (Türkisch)'), p.name, 'required maxlength="80"')}${field('p-de', L('Almanca adı', 'Name (Deutsch)'), p.de, 'maxlength="80"')}</div><div class="two"><label>${L('Bölüm', 'Kategorie')}<select id="p-cat">${opt(cats, p.cat, cat)}</select></label><label>${L('Birim', 'Einheit')}<select id="p-unit">${opt(['kg', 'L', 'adet', 'demet', 'paket', 'kasa'], p.unit, un)}</select></label></div><div class="two">${field('p-min', L('Uyarı sınırı', 'Warnen ab'), p.min || '', 'inputmode="decimal"')}${field('p-price', L('Birim fiyatı (€)', 'Preis je Einheit (€)'), p.price || '', 'inputmode="decimal"')}</div>${field('p-sup', L('Tedarikçi', 'Lieferant'), p.supplier, 'maxlength="80"')}<small>${L('Stok uyarı sınırına inince program kendiliğinden “Az kaldı” bildirimi gönderir.', 'Fällt der Bestand auf diesen Wert, kommt automatisch eine Mitteilung.')}</small><p class="err" role="alert"></p><div class="r"><button class="b pri">${L('Kaydet', 'Speichern')}</button>${id ? `<button type="button" class="b" data-a="pdel" data-id="${id}">${L('Ürünü sil', 'Produkt löschen')}</button>` : ''}</div></form>`);
}
async function prodView(id) {
  const p = byId(S.products, id); if (!p) return; const T = { use: L('Kullanıldı', 'Verbraucht'), in: L('Geldi', 'Eingang'), count: L('Sayım farkı', 'Zähldifferenz'), waste: L('Atıldı', 'Verdorben') };
  const draw = m => open(`<div class="f">${head(pn(p))}<div class="r"><span class="tag ${p.status}">${ST(p.status)}</span><b>${esc(qty(p))}</b></div>${p.supplier || p.price ? `<small>${[p.supplier && esc(p.supplier), p.price && E(p.price) + ' / ' + esc(un(p.unit))].filter(Boolean).join(' · ')}</small>` : ''}<div class="r"><button class="b pri" data-a="ksheet" data-id="${id}" data-v="count">${L('Stok gir', 'Bestand eingeben')}</button><button class="b" data-a="ksheet" data-id="${id}" data-v="in">${L('Mal geldi', 'Wareneingang')}</button><button class="b" data-a="pedit" data-id="${id}">${L('Düzenle', 'Bearbeiten')}</button></div><b>${L('Son hareketler', 'Letzte Bewegungen')}</b><div class="list">${m == null ? '' : m.map(x => `<div class="row"><div><b>${T[x.type]}</b><small>${esc(when(x.at))} · ${esc(x.by)}</small></div><span>${x.delta > 0 ? '+' : ''}${N(x.delta)} ${esc(un(p.unit))}</span></div>`).join('') || `<div class="row">${L('Son 30 günde kayıt yok.', 'Keine Einträge in den letzten 30 Tagen.')}</div>`}</div></div>`);
  draw(null); try { const r = await raw('moves', { id }); if (dlg.open) draw(r.moves); } catch { /* geçmiş açılamadı, üst kısım yine görünür */ }
}
function tplDlg(id) {
  const t = byId(S.tpls, id) || { name: '', role: 'Mutfak', start: '10:00', end: '16:00', count: 1, days: [1, 2, 3, 4, 5, 6] };
  open(`<form data-f="tpl" data-id="${id || ''}">${head(L('Vardiya saati', 'Schicht'))}${field('t-name', L('Ad', 'Name'), t.name, `required maxlength="40" placeholder="${L('Örn. Mutfak akşam', 'z. B. Küche abends')}"`)}<div class="two"><label>${L('Görev', 'Funktion')}<select id="t-role">${opt(roles(), t.role, rol)}</select></label>${field('t-count', L('Kaç kişi', 'Personen'), t.count, 'inputmode="numeric"')}</div><div class="two">${field('t-start', L('Başlangıç', 'Von'), t.start, 'type="time" required')}${field('t-end', L('Bitiş', 'Bis'), t.end, 'type="time" required')}</div><div class="r">${DN().map((n, i) => `<label class="chk"><input type="checkbox" name="day" value="${i}"${t.days.includes(i) ? ' checked' : ''}>${n}</label>`).join('')}</div><small>${L('Değişiklik yeni oluşturulan haftalara uygulanır.', 'Gilt für neu angelegte Wochen.')}</small><p class="err" role="alert"></p><div class="r"><button class="b pri">${L('Kaydet', 'Speichern')}</button>${id ? `<button type="button" class="b" data-a="tdel" data-id="${id}">${L('Sil', 'Löschen')}</button>` : ''}</div></form>`);
}
function shiftDlg(id, d, u) { const s = byId(W && W.shifts, id) || { role: 'Mutfak', start: '11:00', end: '16:00', date: d }; open(`<form data-f="shift" data-id="${id || ''}" data-d="${s.date}" data-u="${id ? '' : u || ''}">${head((id ? L('Vardiyayı değiştir', 'Dienst ändern') : L('Vardiya ekle', 'Dienst hinzufügen')) + ' · ' + dm(s.date))}<label>${L('Görev', 'Funktion')}<select id="s-role">${opt(roles(), s.role, rol)}</select></label><div class="two">${field('s-start', L('Başlangıç', 'Von'), s.start, 'type="time" required')}${field('s-end', L('Bitiş', 'Bis'), s.end, 'type="time" required')}</div><p class="err" role="alert"></p><button class="b pri">${L('Kaydet', 'Speichern')}</button></form>`); }
function shopText() { const g = {}; for (const a of S.alerts) { if (a.state !== 'open') continue; const p = byId(S.products, a.productId), k = (p && p.supplier) || L('Tedarikçi yazılmamış', 'Ohne Lieferant'); (g[k] = g[k] || []).push('- ' + (p ? pn(p) : a.name) + (a.status === 'low' ? ' (' + ST('low') + ')' : '') + (a.note ? ' ' + a.note : '')); } return Object.entries(g).map(([k, l]) => k + '\n' + l.join('\n')).join('\n\n'); }
const table = sep => { const f = v => { let s = typeof v === 'number' ? N(v).replace(/\s|[.](?=\d{3}(\D|$))/g, '') : String(v); if (/^[=+\-@]/.test(s) && typeof v !== 'number') s = "'" + s; return sep === ';' ? '"' + s.replace(/"/g, '""') + '"' : s.replace(/\t|\n/g, ' '); }; return [[L('Ürün', 'Produkt'), L('Birim', 'Einheit'), L('Kullanılan', 'Verbrauch'), L('Önceki dönem', 'Zeitraum davor'), L('Atılan', 'Verdorben'), L('Gelen', 'Eingang'), L('Kaç kez bitti', 'Wie oft aus'), L('Stok', 'Bestand'), L('Tutar €', 'Kosten €')], ...repRows().map(r => [pn(r), un(r.unit), r.used, r.prev, r.waste, r.came, r.outs, r.qty == null ? '' : r.qty, Math.round(r.used * r.price * 100) / 100])].map(r => r.map(f).join(sep)).join('\n'); };
async function copy(t) { try { await navigator.clipboard.writeText(t); toast(L('Kopyalandı', 'Kopiert')); } catch { open(`<div class="f">${head(L('Metni seçip kopyala', 'Text markieren und kopieren'))}<pre style="white-space:pre-wrap;user-select:all;margin:0">${esc(t)}</pre></div>`); } }
const confirmDlg = (t, b, fn) => { confirmDlg.fn = fn; open(`<div class="f">${head(t)}<p class="err" role="alert"></p><div class="r"><button class="b hot" data-a="yes">${b}</button><button class="b" data-a="close">${L('Vazgeç', 'Abbrechen')}</button></div></div>`); };
function notifDlg() {
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone, on = canPush() && Notification.permission === 'granted' && LS.get('push') === S.me.id;
  open(`<div class="f">${head(L('Bildirimler', 'Mitteilungen'))}${DEMO ? `<p>${L('Canlı sürümde bunlar telefona bildirim olarak gelir.', 'In der Live-Version kommen diese als Mitteilung aufs Handy.')}</p>` : on ? `<p>${L('Bu telefonda bildirimler açık.', 'Mitteilungen sind auf diesem Gerät an.')}</p>` : ios ? `<p>${L('iPhone’da önce Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokun. Uygulamayı oradan açıp bildirimleri aç.', 'Am iPhone zuerst Teilen, dann „Zum Home-Bildschirm“. Danach dort öffnen und Mitteilungen einschalten.')}</p>` : canPush() ? `<button class="b hot" data-a="push">${L('Bu telefonda bildirimleri aç', 'Mitteilungen einschalten')}</button>` : `<p>${L('Bu tarayıcı bildirim desteklemiyor.', 'Dieser Browser unterstützt keine Mitteilungen.')}</p>`}<p class="err" role="alert"></p><div class="list">${S.notifs.map(n => { const x = n[lang] || n.tr; return `<div class="row"><div><b>${esc(x[0])}</b><small>${esc(x[1])} · ${esc(when(n.at))}</small></div></div>`; }).join('') || `<div class="row">${L('Henüz bildirim yok.', 'Noch keine Mitteilungen.')}</div>`}</div></div>`);
  if (S.notifs[0] && S.notifs[0].at > (S.me.seen || 0)) raw('seen').then(() => { S.me.seen = Date.now(); render(); }).catch(() => {});
}
async function pushOn() {
  const e = $('#dlg .err');
  try {
    if (await Notification.requestPermission() !== 'granted') { e.textContent = L('İzin verilmedi. Telefonun ayarlarından bu uygulamanın bildirimlerini aç.', 'Nicht erlaubt. Bitte in den Geräteeinstellungen aktivieren.'); return; }
    const reg = await navigator.serviceWorker.ready, { key } = await raw('pushKey'), b = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b });
    await raw('subscribe', { sub: sub.toJSON(), test: true }); LS.set('push', S.me.id); notifDlg();
  } catch (x) { e.textContent = L('Bildirim açılamadı. Tekrar dene.', 'Hat nicht geklappt. Bitte erneut.'); console.error(x); }
}
function press(k) { const t = dlg.open && K ? 'v' : 'c'; let v = t === 'v' ? K.v : code; if (k === 'x') v = ''; else if (k === 'b') v = v.slice(0, -1); else if (k === ',') { if (!v.includes(',')) v = (v || '0') + ','; } else if (v.length < 8) v = v === '0' && t === 'v' ? k : v + k; if (t === 'v') { K.v = v; drawSheet(); } else { code = v; loginErr = ''; render(); } }

/* ---------- Dokunuşlar ---------- */
const A = {
  close: () => dlg.close(), yes: () => confirmDlg.fn(), toastgo: () => { $('#toast').innerHTML = ''; if (toast.go) toast.go(); },
  lang: () => { lang = L('de', 'tr'); LS.set('lang', lang); if (S) raw('lang', { lang }).catch(() => {}); render(); },
  tab: d => { tab = d.v; q = ''; history.replaceState(null, '', '#' + tab); render(); scrollTo(0, 0); if (tab === 'rapor') loadReport().then(render).catch(e => toast(errText(e.code))); },
  login: async () => { try { await raw('login', { code }); code = ''; loginErr = ''; tab = ''; await load(); } catch (e) { code = ''; loginErr = errText(e.code); render(); } },
  setup: async () => { try { const r = await raw('setup', { setup: $('#su-code').value, name: $('#su-name').value, lang }); await load(); open(`<div class="f">${head(L('Kodları bir yere yaz', 'Codes notieren'))}<p>${L('Patron kodun', 'Dein Chef-Code')}</p><div class="code">${esc(r.owner)}</div><p>${L('Mutfak tabletinin kodu', 'Code für das Küchen-Tablet')}</p><div class="code">${esc(r.kitchen)}</div></div>`); } catch (e) { loginErr = e.code === 'code' ? L('Kurulum kodu yanlış.', 'Einrichtungscode ist falsch.') : errText(e.code); const c = $('#su-code').value, n = $('#su-name').value; render(); if ($('#su-code')) { $('#su-code').value = c; $('#su-name').value = n; } } },
  logout: async () => { await raw('logout').catch(() => {}); LS.set('state', null); LS.set('push', null); S = null; tab = ''; view = 'login'; render(); },
  kcat: d => { kcat = d.v; q = ''; render(); $('.shelf').scrollTop = 0; },
  ksheet: d => sheet(d.id, d.v), kin: d => sheet(d.id, 'in'), ktype: d => { K.type = d.v; drawSheet(); },
  kst: d => {
    const p = byId(S.products, d.id), was = p.status, tracked = d.v === 'out' && p.qty > 0, mid = C.uid();
    p.status = d.v; if (tracked) p.qty = 0; render();
    toast(pn(p) + ': ' + ST(d.v) + (d.v === 'ok' ? '' : L(' · patrona bildirildi', ' · Chef informiert')), [L('Geri al', 'Rückgängig'), async () => { if (tracked) await kitchenSend('undo', { moveId: mid }); await kitchenSend('status', { id: p.id, status: was }); }]);
    kitchenSend('status', { id: p.id, status: d.v, moveId: mid });
  },
  ksave: async () => { const p = byId(S.products, K.id), v = parseNum(K.v), mid = C.uid(), a = { id: K.id, type: K.type, qty: v, moveId: mid }, T = { use: L('kullanıldı', 'verbraucht'), in: L('geldi', 'eingetroffen'), count: L('sayıldı', 'gezählt'), waste: L('atıldı', 'verdorben') }; dlg.close(); toast(`${pn(p)}: ${N(v)} ${un(p.unit)} ${T[a.type]}`, [L('Geri al', 'Rückgängig'), () => kitchenSend('undo', { moveId: mid })]); await kitchenSend('move', a); },
  missing: () => open(`<form data-f="missing">${head(L('Ne eksik?', 'Was fehlt?'))}${field('m-name', L('Ürün', 'Produkt'), '', 'required maxlength="80"')}${field('m-note', L('Not (isteğe bağlı)', 'Notiz (optional)'), '', 'maxlength="120"')}<p class="err" role="alert"></p><button class="b hot">${L('Patrona bildir', 'Chef informieren')}</button></form>`),
  al: d => save('alert', { id: d.id, state: d.v }), came: d => sheet(d.id, 'in'),
  shop: () => { const t = shopText(); open(`<div class="f">${head(L('Alışveriş listesi', 'Einkaufsliste'))}<pre style="white-space:pre-wrap;font:inherit;margin:0">${esc(t || L('Sipariş bekleyen ürün yok.', 'Nichts offen.'))}</pre>${t ? `<div class="r"><button class="b pri" data-a="copy" data-t="${esc(t)}">${L('Kopyala', 'Kopieren')}</button><a class="b" style="text-decoration:none;color:inherit;display:inline-grid;place-items:center" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t)}">WhatsApp</a></div>` : ''}</div>`); },
  copy: d => copy(d.t), copyrep: () => R && copy(table('\t')),
  csv: () => { if (!R) return; const u = URL.createObjectURL(new Blob(['\ufeff' + table(';')], { type: 'text/csv' })), a = document.createElement('a'); a.href = u; a.download = `jovanotti-${C.localDate(R.from)}-${C.localDate(R.to - 1)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); },
  sf: d => { stockF = d.v; render(); }, pview: d => prodView(d.id), pedit: d => prodDlg(d.id),
  pdel: d => confirmDlg(L('Ürün ve rapordaki geçmişi listeden kalksın mı?', 'Produkt samt Verlauf aus der Liste entfernen?'), L('Ürünü sil', 'Produkt löschen'), () => save('productDel', { id: d.id })),
  period: d => { period = d.v === 'x' ? 'x' : +d.v; if (period !== 'x') LS.set('period', period); loadReport().then(render).catch(e => toast(errText(e.code))); },
  wk: async d => { wk = +d.v ? C.addDays(wk, +d.v) : C.monday(C.localDate()); W = null; render(); try { await loadWeek(); } catch (e) { toast(errText(e.code)); } render(); },
  auto, make: () => save('weekMake', { monday: wk }), pick: d => pickDlg(d.id), put: d => save('assign', { list: [{ id: d.id, staffId: d.u || null }] }),
  pub: async d => { if (await save('publish', { monday: wk, on: !!d.v })) toast(d.v ? L('Plan yayında, personele bildirim gitti.', 'Plan ist online, das Team wurde informiert.') : L('Plan yayından kalktı.', 'Plan wurde zurückgezogen.')); },
  unassign: async () => { const undo = W.shifts.filter(s => !area || s.role === area).map(s => ({ id: s.id, staffId: s.staffId })); if (await save('assign', { list: undo.map(x => ({ id: x.id, staffId: null })) })) toast(L('Atamalar boşaltıldı.', 'Einteilung geleert.'), [L('Geri al', 'Rückgängig'), () => save('assign', { list: undo })]); },
  wclear: () => confirmDlg(L('Bu haftanın bütün vardiyaları silinsin mi?', 'Alle Dienste dieser Woche löschen?'), L('Haftayı sil', 'Woche löschen'), () => save('weekClear', { monday: wk })),
  sedit: d => shiftDlg(d.id, d.d, d.u), cell: d => cellDlg(d.u, d.d), byp: d => { byP = !!d.v; LS.set('byp', byP); render(); }, area: d => { area = d.v; render(); }, month: d => monthDlg(d.v || C.addDays(wk, 3).slice(0, 7)),
  wcopy: async () => { const r = await save('weekCopy', { monday: wk }); if (r) toast(r.dropped ? L(`Kopyalandı. ${r.dropped} vardiyadaki kişi bu hafta uygun değil, yeri boş kaldı.`, `Kopiert. ${r.dropped} Dienste sind offen, weil die Person nicht kann.`) : L('Geçen haftanın planı kopyalandı.', 'Vorwoche wurde kopiert.')); },
  shareplan: () => shareDlg(L('Planı paylaş', 'Plan teilen'), planText()),
  print: () => { const was = byP; byP = true; render(); print(); byP = was; render(); }, sdel: d => save('shiftDel', { id: d.id }), team: d => { team = !!d.v; render(); },
  bday: d => busyDlg(d.d, d.u), bdel: d => save('busyDel', { id: d.id }), ball: (d, el) => { $('#hrs').hidden = el.checked; },
  uedit: d => userDlg(d.id, d.kind), udel: d => confirmDlg(L('Kişi silinsin mi? Gelecek vardiyaları boşa çıkar.', 'Person löschen? Künftige Dienste werden frei.'), L('Kişiyi sil', 'Person löschen'), () => save('userDel', { id: d.id })),
  newcode: async d => { const u = byId(S.users, d.id), r = await save('code', { id: d.id }); if (r) codeDlg(u.name, r.code); },
  tedit: d => tplDlg(d.id), tdel: d => save('tplDel', { id: d.id }), notifs: notifDlg, push: pushOn
};
const V = id => $('#' + id).value;
const F = {
  missing: async () => { const a = { name: V('m-name'), note: V('m-note') }; dlg.close(); toast(a.name + L(' · patrona bildirildi', ' · Chef informiert')); await kitchenSend('missing', a); },
  product: f => { const m = parseNum(V('p-min') || 0), c = parseNum(V('p-price') || 0); if (m == null || c == null) { $('#dlg .err').textContent = L('Sınır ve fiyat sayı olmalı.', 'Bitte Zahlen eingeben.'); return; } return save('product', { id: f.dataset.id, name: V('p-name'), de: V('p-de'), cat: V('p-cat'), unit: V('p-unit'), min: m, price: c, supplier: V('p-sup') }); },
  user: async f => { const d = new FormData(f), st = f.dataset.kind === 'staff', name = V('u-name'); if (st && !d.getAll('role').length) { $('#dlg .err').textContent = L('En az bir görev seç.', 'Mindestens eine Funktion wählen.'); return; } const r = await save('user', { id: f.dataset.id, kind: f.dataset.kind, name, roles: d.getAll('role'), ...(st ? { maxHours: parseNum(V('u-h')), maxDays: parseNum(V('u-d')) } : {}), active: f.elements.active ? f.elements.active.checked : true }); if (r && r.code) codeDlg(name, r.code); },
  tpl: f => save('tpl', { id: f.dataset.id, name: V('t-name'), role: V('t-role'), start: V('t-start'), end: V('t-end'), count: parseNum(V('t-count')), days: new FormData(f).getAll('day') }),
  shift: f => save('shift', { id: f.dataset.id, date: f.dataset.d, role: V('s-role'), start: V('s-start'), end: V('s-end'), staffId: f.dataset.u || null }),
  busy: f => { const e = f.elements, r = e.rep.checked; return save('busy', { userId: f.dataset.u, date: r ? null : f.dataset.d, weekday: r ? C.weekday(f.dataset.d) : null, ...(e.all.checked ? {} : { from: e.from.value, to: e.to.value }), note: e.note.value }); },
  settings: async () => { if (await save('settings', { rest: parseNum(V('rest')), dayMax: parseNum(V('dayMax')), open: DN().map((_, i) => $('#o' + i).checked ? [V('of' + i), V('ot' + i)] : null) })) toast(L('Saatler kaydedildi.', 'Zeiten gespeichert.')); }
};
document.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) return press(k.dataset.k); const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset, b); });
document.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, b = f.querySelector('button.pri,button.hot'); if (!F[f.dataset.f] || (b && b.disabled)) return; if (b) b.disabled = true; try { await F[f.dataset.f](f); } finally { if (b) b.disabled = false; } });
document.addEventListener('keydown', e => { if (e.target.closest('input,select')) return; if (view === 'login' || (dlg.open && K && $('#dlg .pad'))) { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('b'); else if (e.key === ',' || e.key === '.') { if (K && dlg.open) press(','); } else if (e.key === 'Enter' && view === 'login' && code.length > 5 && !e.target.closest('button')) A.login(); } });
document.addEventListener('input', e => { if (e.target.id === 'kq' || e.target.id === 'sq') { q = e.target.value; render(); } });
document.addEventListener('change', e => { if ((e.target.id === 'rf' || e.target.id === 'rt') && V('rf') && V('rt') && V('rf') <= V('rt')) { range = [V('rf'), V('rt')]; loadReport().then(render).catch(x => toast(errText(x.code))); } });
dlg.addEventListener('close', () => { K = null; });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

/* Yalnızca bir şey değiştiyse tazeler; yazı yazarken ekrana dokunmaz. */
const typing = () => dlg.open || (document.activeElement && document.activeElement.matches('main input,main select') && tab === 'ayar');
async function poll() { if (DEMO || document.hidden || view !== 'app') return; await flush(); try { const v = (await raw('ver')).ver; if (!online || v !== S.ver) { if (!typing()) await load(); } } catch (e) { if (e.code === 'net' && online) { online = false; if (!typing()) render(); } } }
if (!DEMO) { setInterval(poll, 10000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); }); addEventListener('online', poll); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error); }
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (S && h !== tab && tabs().some(t => t[0] === h)) A.tab({ v: h }); });
globalThis.JV = { load, toast, reset() { tab = ''; q = ''; kcat = ''; W = null; R = null; if (dlg.open) dlg.close(); $('#toast').innerHTML = ''; } };
load();
})();
