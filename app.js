/* توزيع الفرح - Offline-First PWA | Vanilla JS، بدون أي مكتبات */
(() => {
'use strict';

/* ---------- أدوات ---------- */
const KEY = 'farah-wedding-v1';
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const NUM = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const f = n => NUM.format(Math.round((+n || 0) * 100) / 100);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFKD').replace(/[ً-ٰٟـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
const r3 = n => Math.round(n * 1000) / 1000;
const pad = n => String(n).padStart(2, '0');
function fmtTime(t) { const d = new Date(t); const h = d.getHours(); return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'ص' : 'م'}`; }
function fmtDT(t) { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? fmtTime(t) : `${d.getDate()}/${d.getMonth() + 1} ${fmtTime(t)}`; }
function toLocalInput(t) { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const hue = id => { const i = S.cats.findIndex(c => c.id === id); return ((i < 0 ? 0 : i) * 47 + 150) % 360; };

/* ---------- الحالة والتخزين ---------- */
const DEFAULT_UNITS = [{ id: 'u1', name: 'وحدة 1', kg: 1 }, { id: 'u2', name: 'وحدة 2', kg: 1.5 }];
function fresh() { return sanitize(clone(window.SEED)); }

function sanitize(d) {
  if (!d || typeof d !== 'object') return null;
  const seen = new Set();
  const sid = v => { let s = String(v ?? '').replace(/[^\w-]/g, '').slice(0, 40); if (!s || seen.has(s)) s = uid(); seen.add(s); return s; };
  if (d.data && typeof d.data === 'object' && !d.cats) d = d.data;
  if (!Array.isArray(d.cats) || !Array.isArray(d.items) || !Array.isArray(d.baraka)) return null;
  // الوحدات: لو البيانات قديمة (1 / 1.5 كجم) بتتحول لـ «وحدة 1» و«وحدة 2» تلقائي
  const umap = new Map();
  let units = (Array.isArray(d.units) ? d.units : []).filter(u => u && u.id != null && String(u.name || '').trim() && +u.kg > 0)
    .map(u => { const id = sid(u.id); umap.set(String(u.id), id); return { id, name: String(u.name).trim(), kg: r3(+u.kg) }; });
  if (!units.length) { units = clone(DEFAULT_UNITS); units.forEach(u => { seen.add(u.id); umap.set(u.id, u.id); }); }
  const unitOf = v => {
    if (umap.has(String(v))) return umap.get(String(v));
    const kg = +v; if (kg > 0) { let u = units.find(x => x.kg === kg); if (!u) { u = { id: sid('u' + uid()), name: `${f(kg)} كجم`, kg: r3(kg) }; units.push(u); } return u.id; }
    return units[0].id;
  };
  const cmap = new Map();
  const cats = d.cats.filter(c => c && c.id != null && String(c.name || '').trim()).map(c => { const id = sid(c.id); cmap.set(String(c.id), id); return { id, name: String(c.name).trim() }; });
  const items = d.items.filter(i => i && String(i.name || '').trim() && cmap.has(String(i.cat))).map(i => ({
    id: sid(i.id), cat: cmap.get(String(i.cat)), name: String(i.name).trim(),
    count: Math.min(999, Math.max(1, parseInt(i.count) || 1)), unit: unitOf(i.unit),
    done: !!i.done, doneAt: i.done ? (+i.doneAt || Date.now()) : null, note: String(i.note || '')
  }));
  const baraka = d.baraka.filter(b => b && String(b.name || '').trim()).map(b => ({
    id: sid(b.id), name: String(b.name).trim(), total: Math.max(0, +b.total || 0), note: String(b.note || ''),
    batches: (Array.isArray(b.batches) ? b.batches : []).filter(x => x && +x.kg > 0).map(x => ({ id: sid(x.id), kg: +x.kg, at: +x.at || Date.now() }))
  }));
  const st = d.settings && typeof d.settings === 'object' ? d.settings : {};
  return { units, cats, items, baraka, settings: { wake: !!st.wake } };
}

let S = (() => {
  try { const r = localStorage.getItem(KEY); if (r) { const s = sanitize(JSON.parse(r)); if (s) return s; } } catch (e) {}
  return fresh();
})();
let warnedSave = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { if (!warnedSave) { warnedSave = true; toast('⚠ مش قادر يحفظ على الجهاز - خد نسخة احتياطية'); } }
}
const ui = { tab: 'dash', cat: 'all', status: 'all', q: '', logs: new Set(), lf: 'all' };

function mutate(fn, msg) {
  const snap = clone(S);
  fn(); save(); render();
  if (msg) toast(msg, () => { S = snap; save(); render(); toast('اتراجع ✓'); });
}

/* ---------- الحسابات ---------- */
const unitBy = id => S.units.find(u => u.id === id) || S.units[0];
const ukg = i => unitBy(i.unit).kg;           // وزن الوحدة بالكيلو
const ikg = i => r3(i.count * ukg(i));         // وزن الاسم كله
const uname = i => unitBy(i.unit).name;
const bDone = b => r3(b.batches.reduce((s, x) => s + x.kg, 0));
const z = () => ({ tk: 0, dk: 0, tp: 0, dp: 0 });
const add = (a, tk, dk, tp, dp) => { a.tk += tk; a.dk += dk; a.tp += tp; a.dp += dp; };
const P = a => a.tk > 0 ? Math.min(100, Math.round(a.dk / a.tk * 100)) : 0;
const R = a => Math.max(0, a.tk - a.dk);
const RP = a => Math.max(0, a.tp - a.dp);

function stats() {
  const st = { all: z(), bar: z(), cats: {}, units: {} };
  S.units.forEach(u => st.units[u.id] = { ...z(), n: 0 });
  S.cats.forEach(c => st.cats[c.id] = { ...z(), n: 0, nd: 0 });
  for (const it of S.items) {
    const tk = ikg(it), tp = it.count, dk = it.done ? tk : 0, dp = it.done ? tp : 0;
    add(st.all, tk, dk, tp, dp);
    const u = st.units[unitBy(it.unit).id]; add(u, tk, dk, tp, dp); u.n++;
    const c = st.cats[it.cat]; if (c) { add(c, tk, dk, tp, dp); c.n++; if (it.done) c.nd++; }
  }
  for (const b of S.baraka) { const d = bDone(b); add(st.all, b.total, d, 0, 0); add(st.bar, b.total, d, b.total, d); }
  for (const k of ['tk', 'dk']) { st.all[k] = r3(st.all[k]); st.bar[k] = r3(st.bar[k]); }
  return st;
}

/* ---------- الأسماء المكررة ---------- */
function dupIndex() {
  const m = new Map();
  const push = (k, o) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(o); };
  S.items.forEach(i => push(norm(i.name), { type: 'item', id: i.id, cat: S.cats.find(c => c.id === i.cat)?.name || '', qty: `${i.count} × ${uname(i)} (${f(ikg(i))} كجم)`, done: i.done }));
  S.baraka.forEach(b => push(norm(b.name), { type: 'bar', id: b.id, cat: 'البركة', qty: `${f(b.total)} كجم`, done: bDone(b) >= b.total && b.total > 0 }));
  return m;
}
const dupBadge = (list, id, kind) => list && list.length > 1
  ? `<button class="dup" data-act="dup" data-kind="${kind}" data-id="${id}" aria-label="اسم مكرر">⚠ مكرر ×${list.length}</button>` : '';

/* ---------- واجهة عامة ---------- */
let toastT, undoFn = null;
const toastEl = $('#toast');
function toast(msg, undo) {
  undoFn = undo || null;
  toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">تراجع</button>' : ''}`;
  toastEl.classList.add('show'); clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), undo ? 6000 : 2600);
}

const sheetEl = $('#sheet'); let sheetT, pendingConfirm = null;
function openSheet(html) {
  clearTimeout(sheetT); if (pendingConfirm) { const r = pendingConfirm; pendingConfirm = null; r(false); }
  sheetEl.innerHTML = `<div class="sheet-back" data-act="closesheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  sheetEl.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => sheetEl.classList.add('open')));
  const af = sheetEl.querySelector('[autofocus]'); if (af) setTimeout(() => { af.focus(); if (af.select && af.type !== 'number') af.select(); }, 250);
}
function closeSheet() {
  if (pendingConfirm) { const r = pendingConfirm; pendingConfirm = null; r(false); }
  sheetEl.classList.remove('open'); clearTimeout(sheetT);
  sheetT = setTimeout(() => { sheetEl.hidden = true; sheetEl.innerHTML = ''; }, 220);
}
function confirmBox(title, msg, ok = 'تأكيد', danger = true) {
  return new Promise(res => {
    openSheet(`<h2>${esc(title)}</h2><p class="hint" style="margin:-6px 0 16px;font-size:15px">${esc(msg)}</p>
      <div class="actions"><button class="btn ${danger ? 'danger' : 'primary'}" data-act="confirm-yes">${esc(ok)}</button><button class="btn" data-act="closesheet">إلغاء</button></div>`);
    pendingConfirm = res;
  });
}

/* ---------- العرض ---------- */
const TITLES = { dash: 'لوحة المتابعة', dist: 'التوزيع', bar: 'البركة', log: 'سجل التسليم', set: 'الإعدادات' };
function setTab(t) {
  ui.tab = t; view.dataset.built = ''; window.scrollTo(0, 0); render();
}
function render() {
  $('#title').textContent = TITLES[ui.tab];
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#fab').hidden = !(ui.tab === 'dist' || ui.tab === 'bar');
  $('#gbar').style.width = P(stats().all) + '%';
  ({ dash: renderDash, dist: renderDist, bar: renderBar, log: renderLog, set: renderSet })[ui.tab]();
}
function put(html) { view.innerHTML = html; view.dataset.built = ui.tab; }

/* --- لوحة المتابعة --- */
function group(title, a, extra = '', kgOnly = false) {
  const sm = n => kgOnly ? 'كجم' : `${f(n)} حصة`;
  return `<section class="card grp"><h3>${title}<em>${P(a)}%</em></h3>
    <div class="cols"><div><span>الإجمالي</span><b>${f(kgOnly ? a.tk : a.tp)}</b><small>${kgOnly ? 'كجم' : f(a.tk) + ' كجم'}</small></div>
    <div class="d"><span>تم</span><b>${f(kgOnly ? a.dk : a.dp)}</b><small>${kgOnly ? 'كجم' : f(a.dk) + ' كجم'}</small></div>
    <div class="r"><span>المتبقي</span><b>${f(kgOnly ? R(a) : RP(a))}</b><small>${kgOnly ? 'كجم' : f(R(a)) + ' كجم'}</small></div></div>
    <div class="bar"><i style="width:${P(a)}%"></i></div>${extra}</section>`;
}
function renderDash() {
  const st = stats(), a = st.all, pct = P(a);
  const nTot = S.items.length, nDone = S.items.filter(i => i.done).length;
  const rows = S.cats.map(c => {
    const x = st.cats[c.id];
    return `<button class="crow" data-act="gocat" data-id="${c.id}"><div class="h"><i class="dot" style="--h:${hue(c.id)}"></i><span class="nm">${esc(c.name)}</span><b class="pc">${P(x)}%</b></div>
      <div class="bar"><i style="width:${P(x)}%"></i></div>
      <small>تم ${f(x.dk)} من ${f(x.tk)} كجم · باقي ${f(R(x))} كجم · ${x.nd}/${x.n} اسم</small></button>`;
  }).join('');
  const b = st.bar;
  put(`
  <section class="card hero">
    <div class="ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="48"/><circle class="fg" cx="60" cy="60" r="48" pathLength="100" stroke-dasharray="${pct} 100"/></svg><b>${pct}%</b></div>
    <div><div class="lbl">الإجمالي الكلي</div><div class="big">${f(a.tk)} <small>كجم</small></div><div class="sub">${f(a.tp)} حصة + ${f(b.tk)} كجم بركة · ${nDone}/${nTot} اسم اتسلّم</div></div>
    <div class="trio"><div class="stat"><span>✅ اتسلّم</span><b>${f(a.dk)} كجم</b><small>${f(a.dp)} حصة</small></div>
    <div class="stat"><span>⏳ المتبقي</span><b>${f(R(a))} كجم</b><small>${f(RP(a))} حصة</small></div></div>
  </section>
  ${S.units.map(u => st.units[u.id].n ? group(`${esc(u.name)} <small class="uw">(${f(u.kg)} كجم)</small>`, st.units[u.id]) : '').join('')}
  ${group('البركة (كميات كبيرة)', b, '', true)}
  <div class="stack" style="margin-top:4px">
    <button class="btn primary" data-act="copywa">📋 نسخ ملخص واتساب</button>
    <button class="btn" data-act="copynames">📝 نسخ أسماء المتبقيين</button>
  </div>
  <h2 class="sec">الفئات (اضغط للانتقال)</h2>${rows}
  <button class="crow" data-act="gobar"><div class="h"><i class="dot" style="--h:45"></i><span class="nm">البركة</span><b class="pc">${P(b)}%</b></div>
    <div class="bar"><i style="width:${P(b)}%"></i></div><small>تم ${f(b.dk)} من ${f(b.tk)} كجم · باقي ${f(R(b))} كجم</small></button>`);
}

/* --- التوزيع --- */
function scopeItems() {
  if (ui.cat !== 'all' && !S.cats.some(c => c.id === ui.cat)) ui.cat = 'all'; return ui.cat === 'all' ? S.items : S.items.filter(i => i.cat === ui.cat); }
function renderDist() {
  if (view.dataset.built !== 'dist') {
    view.innerHTML = `<div class="toolbar">
      <div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="ابحث بالاسم..." value="${esc(ui.q)}"><button class="x" data-act="clearq" aria-label="مسح" hidden>×</button></div>
      <div class="chips" id="chips"></div><div class="seg" id="seg"></div></div><div id="strip" class="strip"></div><div id="list"></div>`;
    view.dataset.built = 'dist';
  }
  scopeItems();
  const pend = id => S.items.filter(i => !i.done && (id === 'all' || i.cat === id)).length;
  $('#chips').innerHTML = [{ id: 'all', name: 'الكل' }, ...S.cats].map(c => {
    const n = pend(c.id);
    return `<button class="chip ${ui.cat === c.id ? 'on' : ''}" data-act="setcat" data-id="${c.id}">${esc(c.name)}<em class="${n ? '' : 'z'}">${n || '✓'}</em></button>`;
  }).join('');
  const sg = [['all', 'الكل'], ['pending', 'لسه'], ['done', 'اتسلّم']];
  $('#seg').innerHTML = sg.map(([k, l]) => `<button class="${ui.status === k ? 'on' : ''}" data-act="setstatus" data-id="${k}">${l}</button>`).join('');
  $('#chips .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  renderList();
}
function renderList() {
  const q = norm(ui.q), toks = q.split(' ').filter(Boolean);
  $('.search .x').hidden = !ui.q;
  const catName = id => S.cats.find(c => c.id === id)?.name || '';
  const dups = dupIndex();
  const scope = scopeItems();
  const sc = scope.reduce((a, i) => { a.tp += i.count; a.tk += ikg(i); if (!i.done) { a.rp += i.count; a.rk += ikg(i); } return a; }, { tp: 0, tk: 0, rp: 0, rk: 0 });
  $('#strip').innerHTML = `<span>باقي ${f(sc.rp)} حصة (${f(sc.rk)} كجم)</span><span>من ${f(sc.tp)} حصة</span>`;
  const list = scope.filter(i => {
    if (ui.status === 'pending' && i.done) return false;
    if (ui.status === 'done' && !i.done) return false;
    if (!toks.length) return true;
    const hay = norm(i.name + ' ' + catName(i.cat) + ' ' + i.note);
    return toks.every(t => hay.includes(t));
  });
  const el = $('#list');
  if (!list.length) {
    const adding = ui.q.trim() ? `<button class="btn primary" data-act="addq">➕ إضافة «${esc(ui.q.trim())}» كاسم جديد</button>` : '';
    el.innerHTML = `<div class="empty"><b>${S.items.length ? 'مفيش نتائج' : 'القائمة فاضية'}</b>${ui.status === 'pending' && !ui.q ? 'كله اتسلّم 🎉' : 'جرّب بحث أو فلتر تاني'}${adding}</div>`;
    return;
  }
  el.innerHTML = list.map(i => {
    const d = dups.get(norm(i.name));
    return `<article class="item ${i.done ? 'done' : ''}" data-id="${i.id}">
      <button class="chk" data-act="toggle" data-id="${i.id}" aria-pressed="${i.done}" aria-label="${i.done ? 'إلغاء التسليم' : 'تسليم'} ${esc(i.name)}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
      <div class="body" data-act="edit" data-id="${i.id}" role="button" tabindex="0">
        <div class="nm">${esc(i.name)} ${dupBadge(d, i.id, 'item')}</div>
        <div class="meta"><span class="tag" style="--h:${hue(i.cat)}">${esc(catName(i.cat))}</span>${i.done && i.doneAt ? `<span>✓ ${fmtTime(i.doneAt)}</span>` : ''}</div>
        ${i.note ? `<div class="note">${esc(i.note)}</div>` : ''}
      </div>
      <div class="qty"><b>${i.count}</b><small>${esc(uname(i))} · ${f(ikg(i))} كجم</small></div>
    </article>`;
  }).join('');
}

/* --- البركة --- */
function barCard(b, dups) {
  const d = bDone(b), rem = r3(Math.max(0, b.total - d)), over = r3(Math.max(0, d - b.total));
  const pct = b.total ? Math.min(100, Math.round(d / b.total * 100)) : 0, dis = rem <= 0 ? 'disabled' : '';
  const log = [...b.batches].sort((x, y) => y.at - x.at);
  return `<article class="card bcard ${rem <= 0 && b.total ? 'full' : ''}">
    <header><div><h3>${esc(b.name)} ${rem <= 0 && b.total ? '<span class="fin">خلصت ✓</span>' : ''} ${dupBadge(dups.get(norm(b.name)), b.id, 'bar')}</h3>${b.note ? `<div class="note">${esc(b.note)}</div>` : ''}</div>
      <button class="icon" data-act="bedit" data-id="${b.id}" aria-label="تعديل"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg></button></header>
    <div class="cols"><div><span>المطلوب</span><b>${f(b.total)}</b><small>كجم</small></div><div class="d"><span>تم</span><b>${f(d)}</b><small>كجم</small></div><div class="r"><span>باقي</span><b>${f(rem)}</b><small>كجم</small></div></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${over ? `<p class="warn-t">⚠ زيادة ${f(over)} كجم عن المطلوب</p>` : ''}
    <div class="quick">
      ${[5, 10, 25].map(n => `<button class="btn" data-act="bq" data-id="${b.id}" data-n="${n}" ${dis}>+${n}</button>`).join('')}
      <button class="btn primary full" data-act="bremain" data-id="${b.id}" ${dis}>تسليم الباقي (${f(rem)} كجم)</button>
    </div>
    <div class="custom"><input type="number" inputmode="decimal" min="0" step="any" placeholder="كمية تانية (كجم)" id="bc-${b.id}" enterkeyhint="done"><button class="btn sm" data-act="bcustom" data-id="${b.id}">سجّل</button></div>
    <details data-lid="${b.id}" ${ui.logs.has(b.id) ? 'open' : ''}><summary>سجل الدفعات (${log.length})</summary>
      <ul class="log">${log.length ? log.map(x => `<li><button data-act="bbatch" data-id="${b.id}" data-bid="${x.id}"><span class="t">${fmtDT(x.at)}</span><b>+${f(x.kg)} كجم</b><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button></li>`).join('') : '<li class="hint">لسه مفيش دفعات اتسجلت</li>'}</ul></details>
  </article>`;
}
function renderBar() {
  const st = stats().bar, dups = dupIndex();
  put(`<section class="card hero" style="grid-template-columns:1fr">
    <div class="lbl">إجمالي البركة</div><div class="big">${f(st.tk)} <small>كجم</small></div>
    <div class="trio"><div class="stat"><span>✅ اتسلّم</span><b>${f(st.dk)} كجم</b><small>${P(st)}%</small></div><div class="stat"><span>⏳ المتبقي</span><b>${f(R(st))} كجم</b><small>${S.baraka.length} بند</small></div></div></section>
    ${S.baraka.length ? S.baraka.map(b => barCard(b, dups)).join('') : '<div class="empty"><b>مفيش بنود في البركة</b>اضغط «إضافة» عشان تضيف بند</div>'}`);
}

/* --- سجل التسليم (مُستنتج من البيانات نفسها، فمستحيل يختلف عنها) --- */
function logEntries() {
  const cn = id => S.cats.find(c => c.id === id)?.name || '';
  const L = [];
  S.items.forEach(i => { if (i.done) L.push({ k: 'item', id: i.id, at: i.doneAt || 0, name: i.name, where: cn(i.cat), h: hue(i.cat), amt: `${i.count} × ${esc(uname(i))} · ${f(ikg(i))} كجم` }); });
  S.baraka.forEach(b => b.batches.forEach(x => L.push({ k: 'bar', id: b.id, bid: x.id, at: x.at, name: b.name, where: 'البركة', h: 45, amt: `+${f(x.kg)} كجم` })));
  return L.sort((a, b) => b.at - a.at);
}
function renderLog() {
  const all = logEntries(), list = all.filter(e => ui.lf === 'all' || e.k === ui.lf);
  const tabs = [['all', `الكل (${all.length})`], ['item', 'الأسماء'], ['bar', 'البركة']];
  let html = `<div class="lfilter">${tabs.map(([k, l]) => `<button class="${ui.lf === k ? 'on' : ''}" data-act="lfilter" data-id="${k}">${l}</button>`).join('')}</div>`;
  if (!list.length) { put(html + '<div class="empty"><b>السجل فاضي</b>أي تسليم هيظهر هنا بالوقت، وتقدر تتراجع عنه</div>'); return; }
  let day = '';
  const today = new Date().toDateString(), yest = new Date(Date.now() - 864e5).toDateString();
  for (const e of list) {
    const d = new Date(e.at), ds = d.toDateString();
    if (ds !== day) { day = ds; html += `<div class="lday">${ds === today ? 'النهارده' : ds === yest ? 'امبارح' : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`}</div>`; }
    html += `<div class="lrow"><span class="tm">${fmtTime(e.at)}</span><div class="bd"><b>${esc(e.name)}</b><small><span class="tag" style="--h:${e.h}">${esc(e.where)}</span><span class="amt">${e.amt}</span></small></div>
      <button class="un" data-act="logundo" data-kind="${e.k}" data-id="${e.id}" ${e.bid ? `data-bid="${e.bid}"` : ''}>تراجع</button></div>`;
  }
  put(html);
}

/* --- الإعدادات --- */
let deferredInstall = null;
function renderSet() {
  const st = stats();
  put(`
  <section class="card"><h3>الفئات</h3>
    <div>${S.cats.map(c => `<div class="list-row"><i class="dot" style="--h:${hue(c.id)}"></i><span class="nm">${esc(c.name)}</span><small>${st.cats[c.id].n} اسم</small>
      <button class="icon" data-act="rencat" data-id="${c.id}" aria-label="تعديل الاسم"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>
      <button class="icon" data-act="delcat" data-id="${c.id}" aria-label="حذف" style="color:var(--danger)"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`).join('') || '<p class="hint">مفيش فئات - ضيف فئة</p>'}</div>
    <form class="inline-form" data-form="newcat"><input name="name" type="text" placeholder="اسم فئة جديدة" autocomplete="off" required><button class="btn primary sm" type="submit">إضافة</button></form>
  </section>
  <section class="card"><h3>الوحدات</h3>
    <div>${S.units.map(u => `<div class="list-row"><span class="nm">${esc(u.name)}</span><small>${f(u.kg)} كجم · ${st.units[u.id].n} اسم</small>
      <button class="icon" data-act="editunit" data-id="${u.id}" aria-label="تعديل"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>
      <button class="icon" data-act="delunit" data-id="${u.id}" aria-label="حذف" style="color:var(--danger)"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`).join('')}</div>
    <form class="inline-form" data-form="newunit"><input name="name" type="text" placeholder="اسم الوحدة" autocomplete="off" required><input name="kg" type="number" inputmode="decimal" min="0.001" step="any" placeholder="كجم" required style="max-width:90px"><button class="btn primary sm" type="submit">إضافة</button></form>
    <p class="hint">وزن الوحدة بيتحسب بيه وزن كل الأسماء اللي عليها. لو غيّرته، الحسابات كلها بتتعدّل.</p>
  </section>
  <section class="card"><h3 style="margin-bottom:10px">نسخة احتياطية</h3>
    <div class="two"><button class="btn" data-act="export">⬇ تصدير JSON</button><button class="btn" data-act="import">⬆ استيراد</button></div>
    <p class="hint">البيانات بتتحفظ تلقائي على الجهاز. خد نسخة احتياطية قبل ما تمسح بيانات المتصفح.</p>
  </section>
  <section class="card"><h3 style="margin-bottom:6px">أدوات الميدان</h3>
    <label class="sw"><span>إبقاء الشاشة منوّرة<br><small class="hint" style="margin:0">عشان الموبايل ما يقفلش وقت التوزيع</small></span><input type="checkbox" data-act="wake" ${S.settings.wake ? 'checked' : ''}></label>
    ${deferredInstall ? '<button class="btn primary" data-act="install" style="margin-top:8px">📲 تثبيت التطبيق</button>' : '<p class="hint">للتثبيت: أندرويد ← قائمة المتصفح ← «تثبيت التطبيق». آيفون ← مشاركة ← «إضافة إلى الشاشة الرئيسية».</p>'}
  </section>
  <section class="card"><h3 style="margin-bottom:10px">إعادة ضبط</h3>
    <button class="btn danger" data-act="reset">↺ رجّع بيانات الشيت الأصلية</button>
    <p class="hint">بيمسح كل التسليمات والتعديلات ويرجّع الـ131 سجل زي ما كانوا في الإكسل.</p></section>`);
}

/* ---------- النماذج ---------- */
function itemForm(it, preCat, preName) {
  if (!S.cats.length) { toast('ضيف فئة الأول من الإعدادات'); setTab('set'); return; }
  const e = it || { id: '', name: preName || '', cat: preCat, count: 1, unit: S.units[0].id, done: false, note: '' };
  openSheet(`<h2>${it ? 'تعديل' : 'إضافة اسم'}</h2>
  <form data-form="item" autocomplete="off"><input type="hidden" name="id" value="${esc(e.id)}">
    <div class="field"><label>الاسم</label><input type="text" name="name" value="${esc(e.name)}" required ${it ? '' : 'autofocus'}></div>
    <div id="dupbox"></div>
    <div class="field"><label>الفئة</label><select name="cat">${S.cats.map(c => `<option value="${c.id}" ${c.id === e.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label>العدد</label><div class="stepper"><button type="button" data-act="step" data-d="-1" aria-label="أقل">−</button><input type="number" name="count" inputmode="numeric" min="1" max="999" step="1" value="${e.count}"><button type="button" data-act="step" data-d="1" aria-label="أكتر">+</button></div></div>
    <div class="field"><span class="l">الوحدة</span><div class="unit">${S.units.map(u => `<label><input type="radio" name="unit" value="${u.id}" ${u.id === unitBy(e.unit).id ? 'checked' : ''}><span>${esc(u.name)}<small>${f(u.kg)} كجم</small></span></label>`).join('')}</div></div>
    <div class="calc"><span>الوزن الكلي</span><b id="calc">0 كجم</b></div>
    <div class="field"><label>ملاحظة (اختياري)</label><input type="text" name="note" value="${esc(e.note)}"></div>
    <label class="chkrow"><input type="checkbox" name="done" ${e.done ? 'checked' : ''}> اتسلّم</label>
    <div class="actions" style="margin-top:12px"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-act="closesheet">إلغاء</button>
    ${it ? `<button class="btn danger wide" type="button" data-act="delitem" data-id="${it.id}">🗑 حذف</button>` : ''}</div>
  </form>`);
  updateItemForm($('form[data-form=item]'));
}
function updateItemForm(form) {
  if (!form) return;
  const c = Math.max(0, parseInt(form.count.value) || 0), u = unitBy(form.querySelector('[name=unit]:checked')?.value).kg;
  $('#calc').textContent = `${f(r3(c * u))} كجم`;
  const id = form.id.value, k = norm(form.name.value), box = $('#dupbox');
  const hits = k ? (dupIndex().get(k) || []).filter(x => x.id !== id) : [];
  box.innerHTML = hits.length ? `<div class="dupwarn">⚠ الاسم ده موجود قبل كده (مش هيمنع الحفظ):<ul>${hits.map(h => `<li>${esc(h.cat)} — ${esc(h.qty)}${h.done ? ' (اتسلّم)' : ''}</li>`).join('')}</ul></div>` : '';
}
function submitItem(form) {
  const fd = new FormData(form), id = fd.get('id'), name = String(fd.get('name') || '').trim();
  if (!name) { form.name.focus(); return; }
  const rec = { name, cat: fd.get('cat'), count: Math.min(999, Math.max(1, parseInt(fd.get('count')) || 1)), unit: unitBy(fd.get('unit')).id, note: String(fd.get('note') || '').trim(), done: fd.get('done') === 'on' };
  closeSheet();
  mutate(() => {
    if (id) { const it = S.items.find(i => i.id === id); if (!it) return; const was = it.done; Object.assign(it, rec); it.doneAt = rec.done ? (was ? it.doneAt : Date.now()) : null; }
    else S.items.push({ id: uid(), ...rec, doneAt: rec.done ? Date.now() : null });
  }, id ? 'اتحفظ التعديل' : `اتضافت «${name}»`);
}

function barForm(b) {
  const e = b || { id: '', name: '', total: '', note: '' };
  openSheet(`<h2>${b ? 'تعديل بند البركة' : 'إضافة بند للبركة'}</h2>
  <form data-form="bar" autocomplete="off"><input type="hidden" name="id" value="${esc(e.id)}">
    <div class="field"><label>الاسم</label><input type="text" name="name" value="${esc(e.name)}" required ${b ? '' : 'autofocus'}></div>
    <div id="dupbox"></div>
    <div class="field"><label>الكمية المطلوبة (كجم)</label><input type="number" name="total" inputmode="decimal" min="0.01" step="any" value="${e.total}" required></div>
    <div class="field"><label>ملاحظة (اختياري)</label><input type="text" name="note" value="${esc(e.note)}"></div>
    <div class="actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-act="closesheet">إلغاء</button>
    ${b ? `<button class="btn danger wide" type="button" data-act="delbar" data-id="${b.id}">🗑 حذف البند وكل دفعاته</button>` : ''}</div></form>`);
}
function submitBar(form) {
  const fd = new FormData(form), id = fd.get('id'), name = String(fd.get('name') || '').trim(), total = parseFloat(fd.get('total'));
  if (!name || !(total > 0)) { toast('اكتب الاسم والكمية'); return; }
  const note = String(fd.get('note') || '').trim(); closeSheet();
  mutate(() => {
    if (id) { const b = S.baraka.find(x => x.id === id); if (b) Object.assign(b, { name, total, note }); }
    else S.baraka.push({ id: uid(), name, total, note, batches: [] });
  }, id ? 'اتحفظ التعديل' : `اتضاف «${name}»`);
}
function batchForm(b, x) {
  openSheet(`<h2>تعديل دفعة — ${esc(b.name)}</h2>
  <form data-form="batch"><input type="hidden" name="id" value="${b.id}"><input type="hidden" name="bid" value="${x.id}">
    <div class="field"><label>الكمية (كجم)</label><input type="number" name="kg" inputmode="decimal" min="0.01" step="any" value="${x.kg}" required autofocus></div>
    <div class="field"><label>الوقت</label><input type="datetime-local" name="at" value="${toLocalInput(x.at)}" required></div>
    <div class="actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-act="closesheet">إلغاء</button>
    <button class="btn danger wide" type="button" data-act="delbatch" data-id="${b.id}" data-bid="${x.id}">🗑 حذف الدفعة</button></div></form>`);
}

/* ---------- الإجراءات ---------- */
const lastTap = {};
function tooSoon(key, ms) { const n = Date.now(); if (lastTap[key] && n - lastTap[key] < ms) return true; lastTap[key] = n; return false; }
function toggleItem(id) {
  if (tooSoon('t' + id, 700)) return; // يمنع الضغطة المزدوجة من إلغاء التسليم
  const it = S.items.find(i => i.id === id); if (!it) return;
  const card = document.querySelector(`.item[data-id="${id}"]`);
  const go = () => mutate(() => { it.done = !it.done; it.doneAt = it.done ? Date.now() : null; },
    it.done ? `رجّعنا «${it.name}» للمتبقي` : `✓ اتسلّم «${it.name}» (${it.count} حصة)`);
  buzz(it.done ? 15 : 35);
  if (card && ui.status !== 'all') { card.classList.add('leaving'); setTimeout(go, 170); } else go();
}
function addBatch(id, kg) {
  const b = S.baraka.find(x => x.id === id); if (!b) return;
  if (!(kg > 0)) { toast('اكتب كمية صحيحة'); return; }
  buzz(30);
  kg = r3(kg); mutate(() => b.batches.push({ id: uid(), kg, at: Date.now() }), `+${f(kg)} كجم — ${b.name}`);
}
const remOf = b => r3(Math.max(0, b.total - bDone(b)));

function whatsappText() {
  const st = stats(), a = st.all, now = new Date();
  const L = [`🥩 *ملخص توزيع الفرح*`, `🕒 ${now.getDate()}/${now.getMonth() + 1} - ${fmtTime(now)}`, ``,
    `*الإجمالي:* ${f(a.tk)} كجم (${f(a.tp)} حصة + ${f(st.bar.tk)} كجم بركة)`, `✅ اتسلّم: ${f(a.dk)} كجم — ${P(a)}%`, `⏳ المتبقي: ${f(R(a))} كجم`, ``, `*حسب الوحدة:*`];
  S.units.forEach(u => { const x = st.units[u.id]; if (x.n) L.push(`• ${u.name} (${f(u.kg)} كجم): اتسلّم ${f(x.dp)}/${f(x.tp)} — باقي ${f(RP(x))} (${f(R(x))} كجم)`); });
  L.push(`• البركة: اتسلّم ${f(st.bar.dk)}/${f(st.bar.tk)} كجم — باقي ${f(R(st.bar))} كجم`, ``, `*حسب الفئة:*`);
  S.cats.forEach(c => { const x = st.cats[c.id]; L.push(`• ${c.name}: ${x.nd}/${x.n} اسم — باقي ${f(RP(x))} حصة (${f(R(x))} كجم) — ${P(x)}%`); });
  S.baraka.forEach(b => L.push(`• البركة - ${b.name}: اتسلّم ${f(bDone(b))}/${f(b.total)} كجم — باقي ${f(remOf(b))} كجم`));
  return L.join('\n');
}
function pendingText() {
  const L = ['⏳ *المتبقي للتوزيع*', ''];
  S.cats.forEach(c => {
    const p = S.items.filter(i => i.cat === c.id && !i.done);
    if (p.length) { L.push(`*${c.name}* (${p.length}):`); p.forEach(i => L.push(`• ${i.name} — ${i.count} × ${uname(i)} (${f(ikg(i))} كجم)`)); L.push(''); }
  });
  const pb = S.baraka.filter(b => remOf(b) > 0);
  if (pb.length) { L.push('*البركة:*'); pb.forEach(b => L.push(`• ${b.name} — باقي ${f(remOf(b))} كجم`)); }
  return L.length > 2 ? L.join('\n').trim() : '🎉 كله اتسلّم';
}
async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); return; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove();
  if (ok) toast(okMsg); else openSheet(`<h2>انسخ النص يدوي</h2><div class="field"><textarea style="width:100%;height:240px;border-radius:12px;padding:10px;border:1.5px solid var(--line);background:var(--surface2)" readonly>${esc(text)}</textarea></div><button class="btn" data-act="closesheet">قفل</button>`);
}

function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'farah-wedding', version: 1, exportedAt: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); const d = new Date();
  a.href = URL.createObjectURL(blob); a.download = `farah-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('اتصدّرت النسخة الاحتياطية');
}
async function importFile(file) {
  if (!file) return;
  let clean = null;
  try { clean = sanitize(JSON.parse(await file.text())); } catch (e) {}
  if (!clean) { toast('الملف مش نسخة احتياطية صالحة'); return; }
  const ok = await confirmBox('استيراد نسخة احتياطية', `هيتم استبدال البيانات الحالية بـ ${clean.items.length} اسم و${clean.baraka.length} بند بركة. متأكد؟`, 'استيراد');
  if (!ok) return; closeSheet();
  mutate(() => { clean.settings = S.settings; S = clean; ui.cat = 'all'; }, 'اتم الاستيراد ✓');
}

/* wake lock */
let wl = null;
async function applyWake() {
  try {
    if (S.settings.wake && 'wakeLock' in navigator && document.visibilityState === 'visible') { if (!wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } }
    else if (wl) { await wl.release(); wl = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', applyWake);

/* ---------- الأحداث ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act],[data-tab]'); if (!t) return;
  if (t.dataset.tab) { setTab(t.dataset.tab); return; }
  const act = t.dataset.act, id = t.dataset.id;
  switch (act) {
    case 'undo': { const u = undoFn; undoFn = null; toastEl.classList.remove('show'); u && u(); break; }
    case 'closesheet': closeSheet(); break;
    case 'confirm-yes': { const r = pendingConfirm; pendingConfirm = null; r && r(true); break; }
    case 'gocat': ui.cat = id; ui.status = 'all'; ui.q = ''; setTab('dist'); break;
    case 'gobar': setTab('bar'); break;
    case 'copywa': copy(whatsappText(), 'اتنسخ الملخص ✓ - الصقه في واتساب'); break;
    case 'copynames': copy(pendingText(), 'اتنسخت أسماء المتبقيين ✓'); break;
    case 'setcat': ui.cat = id; renderDist(); break;
    case 'setstatus': ui.status = id; renderDist(); break;
    case 'clearq': ui.q = ''; $('#q').value = ''; renderList(); $('#q').focus(); break;
    case 'toggle': toggleItem(id); break;
    case 'edit': { const it = S.items.find(i => i.id === id); if (it) itemForm(it); break; }
    case 'add': ui.tab === 'bar' ? barForm() : itemForm(null, ui.cat !== 'all' ? ui.cat : S.cats[0]?.id); break;
    case 'addq': itemForm(null, ui.cat !== 'all' ? ui.cat : S.cats[0]?.id, ui.q.trim()); break;
    case 'step': { const inp = t.parentElement.querySelector('input'); inp.value = Math.min(999, Math.max(1, (parseInt(inp.value) || 0) + +t.dataset.d)); updateItemForm(inp.form); break; }
    case 'delitem': { const it = S.items.find(i => i.id === id); closeSheet(); if (it) mutate(() => { S.items = S.items.filter(i => i.id !== id); }, `اتمسح «${it.name}»`); break; }
    case 'dup': {
      const nm = t.dataset.kind === 'bar' ? S.baraka.find(b => b.id === id)?.name : S.items.find(i => i.id === id)?.name;
      const list = dupIndex().get(norm(nm)) || [];
      openSheet(`<h2>«${esc(nm)}» ظاهر ${list.length} مرات</h2>${list.map(o => `<button class="occ" data-act="${o.type === 'bar' ? 'bedit' : 'edit'}" data-id="${o.id}"><span class="nm">${esc(o.cat)}<small>${esc(o.qty)}</small></span><span class="st ${o.done ? 'ok' : 'no'}">${o.done ? 'اتسلّم' : 'لسه'}</span></button>`).join('')}<button class="btn" data-act="closesheet">قفل</button>`);
      break;
    }
    case 'bq': if (tooSoon('q' + id + t.dataset.n, 300)) break; { const b = S.baraka.find(x => x.id === id); if (b) addBatch(id, Math.min(+t.dataset.n, remOf(b))); break; }
    case 'bremain': if (tooSoon('r' + id, 300)) break; { const b = S.baraka.find(x => x.id === id); if (b) addBatch(id, remOf(b)); break; }
    case 'bcustom': { const inp = $('#bc-' + id); addBatch(id, parseFloat(inp.value)); break; }
    case 'bedit': { const b = S.baraka.find(x => x.id === id); if (b) barForm(b); break; }
    case 'bbatch': { const b = S.baraka.find(x => x.id === id), x = b?.batches.find(y => y.id === t.dataset.bid); if (x) batchForm(b, x); break; }
    case 'delbatch': { const b = S.baraka.find(x => x.id === id); closeSheet(); if (b) mutate(() => { b.batches = b.batches.filter(x => x.id !== t.dataset.bid); }, 'اتمسحت الدفعة'); break; }
    case 'delbar': { const b = S.baraka.find(x => x.id === id); closeSheet(); if (b) mutate(() => { S.baraka = S.baraka.filter(x => x.id !== id); }, `اتمسح «${b.name}»`); break; }
    case 'rencat': { const c = S.cats.find(x => x.id === id); if (!c) break;
      openSheet(`<h2>تعديل اسم الفئة</h2><form data-form="rencat"><input type="hidden" name="id" value="${c.id}"><div class="field"><input type="text" name="name" value="${esc(c.name)}" required autofocus></div><div class="actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-act="closesheet">إلغاء</button></div></form>`); break; }
    case 'delcat': { const c = S.cats.find(x => x.id === id); if (!c) break;
      const n = S.items.filter(i => i.cat === id).length;
      if (await confirmBox(`حذف «${c.name}»؟`, n ? `هيتم حذف ${n} اسم موجودين فيها كمان. تقدر تتراجع بعدها.` : 'الفئة فاضية.', 'حذف')) { closeSheet(); if (ui.cat === id) ui.cat = 'all';
        mutate(() => { S.cats = S.cats.filter(x => x.id !== id); S.items = S.items.filter(i => i.cat !== id); }, `اتحذفت «${c.name}»`); } break; }
    case 'lfilter': ui.lf = id; renderLog(); break;
    case 'logundo': {
      if (tooSoon('u' + (t.dataset.bid || id), 700)) break;
      if (t.dataset.kind === 'item') { const it = S.items.find(i => i.id === id); if (it && it.done) { buzz(15); mutate(() => { it.done = false; it.doneAt = null; }, `اتلغى تسليم «${it.name}»`); } }
      else { const b = S.baraka.find(x => x.id === id), x = b?.batches.find(y => y.id === t.dataset.bid);
        if (x) { buzz(15); mutate(() => { b.batches = b.batches.filter(y => y.id !== x.id); }, `اتلغت دفعة ${f(x.kg)} كجم — ${b.name}`); } }
      break;
    }
    case 'editunit': { const u = S.units.find(x => x.id === id); if (!u) break; const n = S.items.filter(i => i.unit === id).length;
      openSheet(`<h2>تعديل الوحدة</h2><form data-form="editunit" autocomplete="off"><input type="hidden" name="id" value="${u.id}">
        <div class="field"><label>الاسم</label><input type="text" name="name" value="${esc(u.name)}" required></div>
        <div class="field"><label>الوزن (كجم)</label><input type="number" name="kg" inputmode="decimal" min="0.001" step="any" value="${u.kg}" required></div>
        ${n ? `<div class="dupwarn">تغيير الوزن هيعدّل حساب ${n} اسم على الوحدة دي (حتى اللي اتسلّموا).</div>` : ''}
        <div class="actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-act="closesheet">إلغاء</button></div></form>`); break; }
    case 'delunit': { const u = S.units.find(x => x.id === id); if (!u) break;
      if (S.units.length < 2) { toast('لازم تفضل وحدة واحدة على الأقل'); break; }
      const n = S.items.filter(i => i.unit === id).length, others = S.units.filter(x => x.id !== id);
      openSheet(`<h2>حذف «${esc(u.name)}»؟</h2><form data-form="delunit"><input type="hidden" name="id" value="${u.id}">
        ${n ? `<div class="field"><label>فيه ${n} اسم على الوحدة دي، انقلهم لـ:</label><select name="to">${others.map(o => `<option value="${o.id}">${esc(o.name)} (${f(o.kg)} كجم)</option>`).join('')}</select></div>` : '<p class="hint" style="margin:-6px 0 16px">مفيش أسماء على الوحدة دي.</p>'}
        <div class="actions"><button class="btn danger" type="submit">حذف</button><button class="btn" type="button" data-act="closesheet">إلغاء</button></div></form>`); break; }
    case 'export': exportData(); break;
    case 'import': $('#file').click(); break;
    case 'reset':
      if (await confirmBox('رجوع للبيانات الأصلية؟', 'هيمسح كل التسليمات وأي إضافات أو تعديلات، ويرجّع بيانات الشيت الأصلية. خد نسخة احتياطية الأول لو محتاج.', 'أيوه، رجّع')) {
        closeSheet(); mutate(() => { const s = fresh(); s.settings = S.settings; S = s; ui.cat = 'all'; ui.status = 'all'; ui.q = ''; }, 'اترجعت البيانات الأصلية'); } break;
    case 'install': if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; renderSet(); } break;
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !sheetEl.hidden) closeSheet();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.item .body')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Enter' && e.target.id?.startsWith('bc-')) { e.preventDefault(); addBatch(e.target.id.slice(3), parseFloat(e.target.value)); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; renderList(); return; }
  const form = e.target.closest('form[data-form=item]'); if (form) updateItemForm(form);
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-act=wake]')) { S.settings.wake = e.target.checked; save(); applyWake(); }
  if (e.target.id === 'file') { importFile(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('submit', e => {
  const form = e.target.closest('form[data-form]'); if (!form) return; e.preventDefault();
  const k = form.dataset.form, fd = new FormData(form);
  if (k === 'item') submitItem(form);
  else if (k === 'bar') submitBar(form);
  else if (k === 'batch') {
    const kg = parseFloat(fd.get('kg')), at = new Date(fd.get('at')).getTime(), b = S.baraka.find(x => x.id === fd.get('id')), x = b?.batches.find(y => y.id === fd.get('bid'));
    if (!x || !(kg > 0) || isNaN(at)) { toast('البيانات مش صحيحة'); return; }
    closeSheet(); mutate(() => { x.kg = kg; x.at = at; }, 'اتعدّلت الدفعة');
  } else if (k === 'newunit' || k === 'editunit') {
    const name = String(fd.get('name') || '').trim(), kg = r3(parseFloat(fd.get('kg')));
    if (!name || !(kg > 0)) { toast('اكتب اسم الوحدة ووزن أكبر من صفر'); return; }
    if (k === 'newunit') mutate(() => S.units.push({ id: 'u' + uid(), name, kg }), `اتضافت وحدة «${name}»`);
    else { const u = S.units.find(x => x.id === fd.get('id')); if (!u) return; closeSheet(); mutate(() => { u.name = name; u.kg = kg; }, 'اتعدّلت الوحدة'); }
  } else if (k === 'delunit') {
    const id = fd.get('id'), u = S.units.find(x => x.id === id), to = fd.get('to');
    if (!u || S.units.length < 2) return;
    const target = S.units.find(x => x.id === to && x.id !== id) || S.units.find(x => x.id !== id);
    closeSheet(); mutate(() => { S.items.forEach(i => { if (i.unit === id) i.unit = target.id; }); S.units = S.units.filter(x => x.id !== id); }, `اتحذفت «${u.name}»`);
  } else if (k === 'newcat') {
    const name = String(fd.get('name') || '').trim(); if (!name) return;
    mutate(() => S.cats.push({ id: 'c' + uid(), name }), `اتضافت فئة «${name}»`);
  } else if (k === 'rencat') {
    const name = String(fd.get('name') || '').trim(), c = S.cats.find(x => x.id === fd.get('id')); if (!name || !c) return;
    closeSheet(); mutate(() => { c.name = name; }, 'اتغيّر اسم الفئة');
  }
});
document.addEventListener('toggle', e => {
  const id = e.target.dataset?.lid; if (!id) return; e.target.open ? ui.logs.add(id) : ui.logs.delete(id);
}, true);

/* مزامنة لو التطبيق مفتوح في أكتر من تاب: آخر حفظ يتقري بدل ما يتكتب فوقه */
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { const s = sanitize(JSON.parse(e.newValue)); if (s) { S = s; if (ui.tab !== 'dist') view.dataset.built = ''; render(); } } catch (err) {}
});
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} // يقلل احتمال إن المتصفح يمسح البيانات

/* ---------- PWA ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (ui.tab === 'set') renderSet(); });
const off = () => $('#offline').hidden = navigator.onLine;
window.addEventListener('online', off); window.addEventListener('offline', off); off();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

render(); applyWake();
window.__app = { get state() { return S; } }; // للفحص فقط
})();
