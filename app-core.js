/* 國土通檢專案控管：共用工具、資料層（db＋共編）、路由、抽屜、對話框 */
(function () {
'use strict';
const A = window.APP = {};

/* ---------- DOM 小工具 ---------- */
const h = A.h = function (tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
};
const svgNS = 'http://www.w3.org/2000/svg';
A.s = function (tag, attrs) { const e = document.createElementNS(svgNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
A.icon = function (d) { const s = A.s('svg', { viewBox: '0 0 24 24' }); s.innerHTML = d; return s; };
A.$ = (s, r = document) => r.querySelector(s);

/* ---------- 日期（ISO yyyy-mm-dd，本地時間） ---------- */
const pad = n => String(n).padStart(2, '0');
A.iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
A.parse = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
A.today = () => A.iso(new Date());
A.addDays = (s, n) => { const d = A.parse(s); d.setDate(d.getDate() + n); return A.iso(d); };
A.diff = (a, b) => Math.round((A.parse(a) - A.parse(b)) / 86400000);
const WD = ['日', '一', '二', '三', '四', '五', '六'];
A.wd = s => WD[A.parse(s).getDay()];
A.md = s => { if (!s) return '未定'; const d = A.parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); };
A.mdw = s => s ? A.md(s) + '（' + A.wd(s) + '）' : '未定';
/* 日期後面接時間（有填才接），例如 11/9 14:30 */
A.mdt = (s, tm) => A.md(s) + (s && tm ? ' ' + tm : '');
A.roc = s => { if (!s) return ''; const d = A.parse(s); return (d.getFullYear() - 1911) + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); };
A.isoDay = iso => A.iso(new Date(iso)); // 存檔時間是世界時，換成這裡的日期
A.holidaySet = () => { const m = {}; ((A.S.calendar && A.S.calendar.holidays) || []).forEach(x => { if (x && x.date) m[x.date] = x.name || '假日'; }); return m; };
A.isOff = (s, H) => { const d = A.parse(s).getDay(); return d === 0 || d === 6 || !!(H || A.holidaySet())[s]; };
/* 從日期往前推 n 個工作天（週末、國定假日不算） */
A.backWorkdays = (s, n) => { const H = A.holidaySet(); let d = s, c = 0; while (c < n) { d = A.addDays(d, -1); if (!A.isOff(d, H)) c++; } return d; };
A.workdaysBetween = (a, b) => { const H = A.holidaySet(); if (a >= b) return 0; let d = a, c = 0; while (d < b) { d = A.addDays(d, 1); if (!A.isOff(d, H)) c++; } return c; };

/* ---------- 狀態 ---------- */
const S = A.S = {
  ready: false, demo: false, conn: 'wait', canWrite: true, isAdmin: false, myUid: null,
  project: {}, templates: { types: [] }, calendar: { holidays: [] },
  people: [], tasks: [], meetings: [], issues: [], letters: [], reviews: [], duties: [], plan_updates: [], plan_sources: [], plan_versions: [], plan: null,
  peers: [], page: 'overview', drawer: null
};
A.COLLS = ['people', 'tasks', 'meetings', 'issues', 'letters', 'reviews', 'contacts', 'events', 'duties', 'plan_updates', 'plan_sources', 'plan_versions'];
A.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
A.byId = (coll, id) => S[coll].find(x => x.id === id);
A.person = id => S.people.find(p => p.id === id);
A.pname = id => { const p = A.person(id); return p ? p.name : ''; };
/* 工項分兩種：全案期程（國土署排的整體時程）和我們自己的工項。完成率、逾期、提醒、清單都只算自己的 */
A.EXT_CAT = '全案期程';
A.isExt = t => t.ext != null ? !!t.ext : t.cat === A.EXT_CAT || /^署方[：:]/.test(String(t.title || ''));
A.ours = () => S.tasks.filter(t => !A.isExt(t));
// 用 Google 帳號登入時，依成員表的 email 自動對到「我是誰」；對不到才用手選
A.meAuto = () => { const em = window.FB_EMAIL; const p = em && S.people.find(x => String(x.email || '').trim().toLowerCase() === em); return p ? p.id : ''; };
A.meId = () => { const a = A.meAuto(); if (a || window.FB_EMAIL) return a; try { return localStorage.getItem('gt-me') || ''; } catch (_) { return ''; } };
A.setMe = id => { try { localStorage.setItem('gt-me', id); } catch (_) {} };
const PALETTE = ['#e4f1fb', '#e2f3ef', '#fbe9e6', '#efebf7', '#e6eaed', '#fbf1d6', '#e7f3ea', '#f6e6ef'];
A.pcolor = id => { const i = S.people.findIndex(p => p.id === id); return i < 0 ? 'var(--chip)' : PALETTE[i % PALETTE.length]; };
A.avatar = (id, size) => { const n = A.pname(id); return h('span', { class: 'av', style: 'color:#14202b;background:' + A.pcolor(id) + (size ? ';width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .42) + 'px' : ''), title: n || '未指派' }, n ? (/[A-Za-z0-9]$/.test(n) ? n.slice(-1) : n.length >= 3 ? n.slice(1, 2) : n.slice(0, 1)) : '?'); };

/* ---------- 資料層 ---------- */
let db = null, user = null; A.assets = null; A.downloads = null; A.room = null;
let renderQueued = false;
A.schedule = function () { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; A.render(); }); };

function setConn(k, txt) { S.conn = k; const c = A.$('#conn'); if (!c) return; c.className = 'conn ' + k; c.lastChild.textContent = txt; }
A.setConn = setConn;

async function writeErr(e) {
  const code = e && e.code;
  if (code === 'invalid_argument' && !S.canWriteChecked) { S.canWrite = false; A.toast('你目前只有檢視權限，變更沒有儲存。'); A.schedule(); }
  else if (code === 'quota_exceeded') A.toast('資料筆數已達上限，請先刪除不用的資料。');
  else A.toast('儲存失敗，請稍後再試。');
}
function localApply(coll, id, data, merge) {
  const arr = S[coll]; const i = arr.findIndex(x => x.id === id);
  if (data === null) { if (i >= 0) arr.splice(i, 1); }
  else if (i >= 0) arr[i] = merge ? deepMerge(Object.assign({}, arr[i]), data) : Object.assign({ id }, data);
  else arr.push(Object.assign({ id }, data));
  A.schedule();
}
function deepMerge(t, s) { for (const k in s) { if (k.indexOf('.') > 0) { const ps = k.split('.'); let o = t; ps.slice(0, -1).forEach(p => { o[p] = Object.assign({}, o[p] && typeof o[p] === 'object' ? o[p] : {}); o = o[p]; }); o[ps[ps.length - 1]] = s[k]; continue; } if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) t[k] = deepMerge(Object.assign({}, t[k]), s[k]); else t[k] = s[k]; } return t; }
const stamp = () => ({ updatedAt: new Date().toISOString(), updatedBy: S.myUid || null });

A.put = async function (coll, id, data) {
  data = Object.assign({}, data, stamp()); delete data.id;
  if (!db) { localApply(coll, id, data, false); return true; }
  try { await db.collection(coll).doc(id).set(data); A.saved(); return true; } catch (e) { writeErr(e); return false; }
};
A.patch = async function (coll, id, data) {
  data = Object.assign({}, data, stamp());
  if (!db) { localApply(coll, id, data, true); return true; }
  try { await db.collection(coll).doc(id).update(data); A.saved(); return true; } catch (e) { writeErr(e); return false; }
};
A.del = async function (coll, id) {
  if (!db) { localApply(coll, id, null); return true; }
  myDel.add(coll + '/' + id);
  try { await db.collection(coll).doc(id).delete(); A.saved(); return true; } catch (e) { writeErr(e); return false; }
};
A.putConfig = async function (key, data) {
  if (!db) { S[key] = data; A.schedule(); return true; }
  try { await db.doc('config/' + key).set(data); return true; }
  catch (e) { if (e && (e.code === 'invalid_argument' || e.code === 'permission-denied')) A.toast('只有管理者可以修改設定。'); else writeErr(e); return false; }
};

/* 共編：誰在線上、誰正在編哪一筆 */
A.presence = function (patch) { if (A.room) A.room.presence(patch).catch(() => {}); };
A.editorsOf = function (key) { return S.peers.filter(p => !p.sameTab && p.presence && p.presence.rec === key); };
let profCache = {};
A.profiles = async function (ids) { if (!user || !ids.length) return {}; try { const r = await user.profiles(ids); Object.assign(profCache, r); return r; } catch (_) { return {}; } };
const triedP = new Set();
A.needProfiles = function (ids) { const m = ids.filter(i => i && !triedP.has(i)); if (!m.length) return; m.forEach(i => triedP.add(i)); A.profiles(m).then(() => A.schedule()); };
A.profName = id => (profCache[id] && profCache[id].name) || '';

async function boot() {
  A.renderShell();
  if (!window.claude || typeof window.claude.use !== 'function') {
    if (location.protocol === 'file:') {
      await new Promise(r => { const sc = document.createElement('script'); sc.src = 'demo.js'; sc.onload = r; sc.onerror = r; document.head.append(sc); });
      await new Promise(r => { const sc = document.createElement('script'); sc.src = 'demo_plan.js'; sc.onload = r; sc.onerror = r; document.head.append(sc); });
      if (window.DEMO && window.DEMO_PLAN) Object.assign(window.DEMO, window.DEMO_PLAN);
      if (window.DEMO) { Object.assign(S, window.DEMO); S.demo = true; S.isAdmin = true;
        const q = new URLSearchParams(location.search); if (q.get('page')) S.page = q.get('page'); if (q.get('view')) S.schedView = q.get('view'); if (q.get('theme')) document.documentElement.dataset.theme = q.get('theme'); if (q.get('tab')) S.docTab = q.get('tab'); if (q.get('mv')) S.mView = q.get('mv'); }
    }
    S.ready = true; setConn(S.demo ? 'on' : 'off', S.demo ? '本機預覽' : '未連線'); A.render();
    if (window.DEMO_AFTER) setTimeout(window.DEMO_AFTER, 60);
    return;
  }
  db = await window.claude.use('db');
  if (!db) { S.ready = true; setConn('off', '無法連線'); A.render(); A.toast('目前無法連線到共用資料，請重新整理或確認已登入。'); return; }
  user = await window.claude.use('user');
  if (user) {
    try { S.myUid = await user.id(); } catch (_) {}
    try { S.isAdmin = !!(await user.canEdit()); } catch (_) {}
    try { const w = await user.can('data.write'); if (w === false) S.canWrite = false; if (w !== null) S.canWriteChecked = true; } catch (_) {}
  }
  let first = 0; const need = A.COLLS.length + 1;
  const done = () => { first++; if (first >= need && !S.ready) { S.ready = true; setConn('on', ''); A.schedule(); if (A.fillIssueNames) A.fillIssueNames(); } };
  A.COLLS.forEach(c => {
    let got = false;
    db.collection(c).onSnapshot(snap => { const prev = S[c]; S[c] = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); if (got) A.noteChanges(c, snap, prev); if (!got) { got = true; done(); } A.schedule(); },
      () => { if (c === 'contacts' || c === 'events' || c === 'duties' || c.indexOf('plan_') === 0) { S[c + 'Err'] = true; if (!got) { got = true; done(); } return; } setConn('off', '同步中斷'); A.toast('資料同步中斷，請重新整理頁面。'); });
  });
  let gotCfg = false;
  db.collection('config').onSnapshot(snap => {
    snap.docs.forEach(d => { if (['project', 'templates', 'calendar', 'plan'].includes(d.id)) S[d.id] = d.data() || {}; });
    if (!gotCfg) { gotCfg = true; done(); } A.schedule();
  }, () => {});
  setTimeout(() => { if (!S.ready) { S.ready = true; A.schedule(); } }, 6000);
  // 下載、上傳、共編 在背景開啟，拿不到就隱藏相關按鈕
  window.claude.use('downloads').then(d => { A.downloads = d; }).catch(() => {});
  window.claude.use('assets').then(a => { A.assets = a; A.schedule(); }).catch(() => {});
  window.claude.use('room').then(r => {
    A.room = r; if (!r) return;
    let sigO = '', sigR = '';
    r.onPeers(ch => { const ps = ch.peers.filter(p => p.kind === 'viewer'); S.peers = ps;
      const o = JSON.stringify(ps.map(p => p.by || p.peer).sort()), rr = JSON.stringify(ps.filter(p => !p.sameTab && p.presence && p.presence.rec).map(p => p.peer + ':' + p.presence.rec).sort());
      if (o !== sigO) { sigO = o; A.renderOnline(); } if (rr !== sigR) { sigR = rr; A.schedule(); } }, () => {});
    A.presence({ page: S.page, rec: null, me: S.myUid || null });
  }).catch(() => {});
}

/* ---------- 路由與外框 ---------- */
A.PAGES = [['overview', '總覽'], ['schedule', '時程'], ['meetings', '會議'], ['issues', '議題'], ['docs', '文件'], ['contract', '契約'], ['plan', '草案修訂'], ['admin', '後台']];
// 大事紀併到「文件」裡；舊網址和上次停留的頁面照樣找得到
const pageOf = p => { if (p === 'events') { S.docTab = 'events'; return 'docs'; } return A.PAGES.some(x => x[0] === p) ? p : ''; };
A.go = function (p, keep) {
  if (!keep) { if (A.blocked(() => { S.drawer = null; A.go(p); })) return; S.drawer = null; A.closeSearch(); }
  p = pageOf(p) || 'overview'; const same = S.page === p; S.page = p; try { localStorage.setItem('gt-page', p); } catch (_) {}
  A.presence({ page: p }); window.scrollTo({ top: 0 }); if (!same) S.entering = true; A.render();
};
A.renderShell = function () {
  try { const p = pageOf(localStorage.getItem('gt-page')); if (p) S.page = p; } catch (_) {}
  const hash = pageOf((location.hash || '').slice(1)); if (hash) S.page = hash;
  A.$('#brand').addEventListener('click', () => A.go('overview'));
  A.$('#openSearch').addEventListener('click', A.openSearch);
  A.$('#addBtn').addEventListener('click', A.openAdd);
  A.$('#meBtn').addEventListener('click', A.openMe);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); A.openSearch(); }
    if (e.key === 'Escape' && !e.isComposing && !document.querySelector('.mebox')) { if (shutSr) A.closeSearch(); else if (sheetOn()) sheets[sheets.length - 1].shut(); else if (S.drawer) A.closeDrawer(); }
  });
};
/* 頁面選單：黑色膠囊滑到目前這一頁 */
const navPill = quick => { const nav = A.$('#nav'), i = nav.querySelector('i'), b = nav.querySelector('[aria-current]'); if (!i || !b) return; if (quick) i.style.transition = 'none'; i.style.transform = 'translateX(' + b.offsetLeft + 'px)'; i.style.width = b.offsetWidth + 'px'; if (quick) { void i.offsetWidth; i.style.transition = ''; } };
A.renderNav = function () {
  const nav = A.$('#nav'), late = S.ready && A.overdue ? A.overdue().length : 0, mark = S.ready && A.meetPending ? A.meetPending().length : 0, first = !nav.children.length; let moved = false;
  if (first) { nav.append(h('i', { 'aria-hidden': 'true' })); A.PAGES.forEach(([k, label]) => nav.append(h('button', { type: 'button', 'data-p': k, onclick: () => A.go(k) }, label))); new ResizeObserver(() => navPill(true)).observe(nav); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => navPill(true)); }
  nav.querySelectorAll('button').forEach(b => { const k = b.dataset.p, on = k === S.page; b.title = k === 'overview' && late ? late + ' 件逾期' : k === 'meetings' && mark ? mark + ' 場會議過了日期還沒標記' : '';
    if (on === (b.getAttribute('aria-current') === 'page')) return; moved = true; if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (moved) { navPill(first); const b = nav.querySelector('[aria-current]'); if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: first ? 'auto' : 'smooth' }); }
  const n = A.pname(A.meId()) || window.FB_NAME || '', me = A.$('#meBtn'); me.textContent = !n ? '我' : /^[A-Za-z]/.test(n) ? n[0].toUpperCase() : n.length >= 3 ? n.slice(1, 2) : n.slice(0, 1); me.title = n || '我的設定';
};
/* 右上角自己的名字：我是誰、今天的提醒、畫面顏色、動畫、登出 */
A.openMe = function () {
  const auto = !!window.FB_EMAIL, me = A.meId(), root = document.documentElement;
  const seg = (list, now, pick) => { const g = h('div', { class: 'seg' }); const draw = v => g.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === v), onclick: () => { pick(k); draw(k); } }, t))); draw(now); return g; };
  const sel = h('select', { class: 'in sm', id: 'meSel', 'aria-label': '選擇我是哪位成員' }, h('option', { value: '' }, '請選擇'), S.people.map(p => h('option', { value: p.id, selected: p.id === me ? true : null }, p.name)));
  sel.addEventListener('change', () => { A.setMe(sel.value); A.render(); });
  A.pop(A.$('#meBtn'), 'meBox', close => [auto ? h('div', null, h('span', null, A.pname(me) || window.FB_NAME || ''), h('small', null, window.FB_EMAIL)) : h('div', null, '我是', sel),
    auto && !me ? h('div', null, h('small', null, '後台成員表填上這個 email，就會對到你負責的工作。')) : '',
    h('button', { type: 'button', onclick: () => { close(); A.brief(true); } }, '只看我負責的'),
    h('button', { type: 'button', onclick: () => { close(); A.openBell(); } }, '最近更新', h('small', null, unseen() ? unseen() + ' 筆還沒看' : '七天內')), h('hr'),
    h('div', null, '畫面', seg([['light', '淺色'], ['dark', '深色']], root.getAttribute('data-theme') || 'light', v => { root.setAttribute('data-theme', v); try { localStorage.setItem('gt-theme', v); } catch (_) {} })),
    A.fx.forced() ? h('div', null, '動畫', h('small', null, '這台電腦設定為減少動態')) : h('div', null, '動畫', seg([['1', '開'], ['0', '關']], A.fx.on() ? '1' : '0', v => A.fx.set(v === '1'))),
    auto ? h('hr') : '', auto ? h('button', { type: 'button', onclick: () => window.FB_LOGOUT && window.FB_LOGOUT() }, '登出') : ''], '我的設定');
};
// 誰在線上：只顯示其他人，只有自己時不佔位置
A.renderOnline = function () {
  const box = A.$('#online'); if (!box) return;
  const others = S.peers.filter(p => !p.isMe && !p.sameTab); if (!others.length) { box.replaceChildren(); return; }
  const ids = [...new Set(others.map(p => p.by).filter(Boolean))];
  A.profiles(ids).then(() => {
    const seen = new Set(), out = [];
    others.forEach(p => { const key = p.by || p.peer; if (seen.has(key)) return; seen.add(key); const nm = (p.by && A.profName(p.by)) || '成員', pr = p.by && profCache[p.by];
      out.push(h('span', { class: 'av', title: nm + '也在線上' }, pr && pr.avatarUrl ? h('img', { src: pr.avatarUrl, alt: nm }) : nm.slice(0, 1))); });
    box.replaceChildren(...out);
  });
};
/* 重畫：先記下每一筆在哪裡，畫完再從原位移過去 */
A.render = function () {
  if (!A.pages) return;
  A.renderNav(); A.renderBell && A.renderBell();
  const v = A.$('#view'), root = A.$('#main');
  const keep = document.activeElement && v.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (keep || S.dragging || sheetOn()) { A.pendingRender = true; return; }
  const enter = !!S.entering; S.entering = false; if (enter) S.shown = null;
  const old = enter ? null : A.fx.snap(root), foc = document.activeElement && root.contains(document.activeElement) ? document.activeElement.getAttribute('data-f') : '';
  const fn = A.pages[S.page] || A.pages.overview;
  const frag = h('div', { class: 'vw' });
  if (S.demo) frag.append(h('div', { class: 'demo-ribbon' }, '本機預覽：畫面上是示意資料，發佈後會改用共用資料庫。'));
  if (!S.canWrite) frag.append(h('div', { class: 'demo-ribbon' }, '你目前只有檢視權限，無法修改內容。需要編輯權限請聯絡管理者。'));
  fn(frag);
  A.mountDrawer(frag); v.replaceChildren(frag);
  if (enter) A.fx.enter(v); else A.fx.play(root, old);
  if (foc) { const e = v.querySelector('[data-f="' + CSS.escape(foc) + '"]'); if (e) e.focus({ preventScroll: true }); }
  if (S.drawer && A.onXp) A.onXp();
};
document.addEventListener('focusout', () => { setTimeout(() => { if (A.pendingRender && !sheetOn() && !(document.activeElement && document.activeElement.closest('#view') && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) { A.pendingRender = false; A.render(); } }, 120); });

/* ---------- 在原頁展開 ----------
   點一筆，內容就接在那一列下面打開，不另外跳視窗、不蓋暗底；再點一次同一列就收起來。
   這一頁沒有那一列時，先換到它所在的頁面（A.reveal）再打開 */
const vis = () => document.querySelector('#view .xp');
const evt = () => { const e = window.event; return e && e.target && e.target.closest ? e.target : null; };
const hostKey = () => { const t = evt(); if (!t || t.closest('.xp,.sht')) return ''; const r = t.closest('#view [data-k]'); return r ? r.dataset.k : ''; };
const rowOf = (root, k) => (k ? root.querySelector('[data-k="' + CSS.escape(k) + '"]') : null);
// 接在某一列後面：表格要另外包一列；找不到那一列就接在頁面標題下面
function after(host, el, root) {
  if (!host) { const v = root || document.querySelector('#view .vw'), q = v.classList && v.classList.contains('vw') ? v : v.querySelector('.vw') || v, t = q.querySelector(':scope > .page-h'); if (t) t.after(el); else q.prepend(el); return el; }
  if (host.tagName === 'TR') { const tr = h('tr', { class: 'xpr' }, h('td', { colspan: [...host.cells].reduce((a, c) => a + c.colSpan, 0) || 1 }, el)); host.after(tr); return tr; }
  if (host.classList.contains('gx-row')) { const b = host.closest('.gx-box'); el.classList.add('gxp'); if (b) el.style.width = b.clientWidth + 'px'; }
  host.after(el); return el;
}
function fillXp(box, bare) {
  const d = S.drawer, fn = d && A.drawers && A.drawers[d.kind], out = fn && fn(d.id); if (!out) { S.drawer = null; return false; }
  const eds = A.editorsOf(d.kind + ':' + d.id), shut = h('button', { class: 'btn sm', type: 'button', onclick: () => A.closeDrawer() }, '收起');
  box.replaceChildren(h('div', { class: 'xp-i' }, h('h3', { class: 'xp-t' + (bare ? '' : ' vh') }, out.title),
    eds.length ? h('p', { class: 'peerbar' }, '另有 ' + eds.length + ' 位成員正在看這一筆，存檔以最後一次為準。') : '',
    h('div', { class: 'xp-b' }, out.body),
    h('div', { class: 'xp-f' }, out.actions || '', h('span', { class: 'sp' }), out.foot || shut)));
  return true;
}
const makeXp = bare => { const box = h('section', { class: 'xp x-' + S.drawer.kind, 'aria-label': '詳細內容' }); return fillXp(box, bare) ? box : null; };
/* 每次重畫時，把打開的那一筆接回原來那一列下面 */
A.mountDrawer = function (root) {
  const d = S.drawer; if (!d) return; const row = rowOf(root, d.at) || rowOf(root, d.kind + ':' + d.id), box = makeXp(!row); if (!box) return;
  if (row) { row.classList.add('open'); row.setAttribute('aria-expanded', 'true'); } after(row, box, root);
};
const topGap = A.topGap = () => 12;
// 打開後看得到那一列和內容的開頭；離得遠才捲
const showXp = far => { const box = vis(); if (!box) return; const el = box.closest('.xpr') || box, row = el.previousElementSibling || el, r = row.getBoundingClientRect(), e = el.getBoundingClientRect(), g = topGap();
  if (far || r.top < g || r.top > innerHeight * .55 && e.height > innerHeight - r.bottom) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - g - (far ? 40 : 0)), behavior: A.fx.on() && !far ? 'smooth' : 'auto' }); };
A.openDrawer = function (kind, id, at) {
  const cur = S.drawer, key = at || hostKey() || kind + ':' + id, box = vis();
  if (cur && cur.kind === kind && cur.id === id && box) { if (cur.at === key) A.closeDrawer(); else showXp(); return; }
  if (A.blocked(() => A.openDrawer(kind, id, key))) return;
  A.closeSearch();
  S.drawer = { kind, id, at: key }; A.presence({ rec: kind + ':' + id });
  const v = A.$('#view'), row = rowOf(v, key) || rowOf(v, kind + ':' + id);
  if (!row) { const pg = A.reveal && A.reveal[kind] ? A.reveal[kind](id) : S.page; S.drawer.at = kind + ':' + id; A.go(pg || S.page, true); showXp(true); return; }
  // 上面本來開著的收掉時，點的這一列不要跟著跑掉
  const y = row.getBoundingClientRect().top; if (box) { const o = box.closest('.xpr') || box; if (o.previousElementSibling) { o.previousElementSibling.classList.remove('open'); o.previousElementSibling.removeAttribute('aria-expanded'); } o.remove(); }
  const n = makeXp(false); if (!n) return; row.classList.add('open'); row.setAttribute('aria-expanded', 'true'); after(row, n); window.scrollBy(0, row.getBoundingClientRect().top - y);
  A.fx.unfold(n); showXp(); if (A.onXp) A.onXp();
};
/* 收起來。有還沒存的修改（工項）或打到一半的內容時，先在原位問一句；force 為真就直接收 */
A.closeDrawer = function (force) {
  if (!S.drawer) return; if (!force && A.blocked(() => A.closeDrawer(true))) return;
  S.drawer = null; A.presence({ rec: null }); const box = vis(); if (!box) { A.schedule(); return; }
  const el = box.closest('.xpr') || box, row = el.previousElementSibling, g = topGap(), top = row ? row.getBoundingClientRect().top : g;
  if (row) { row.classList.remove('open'); row.removeAttribute('aria-expanded'); if (top < g) window.scrollBy({ top: top - g, behavior: A.fx.on() ? 'smooth' : 'auto' }); }
  A.fx.fold(box, () => { el.remove(); A.pendingRender = false; A.render(); });
};
A.refreshDrawer = function () {
  const box = vis(), a = document.activeElement; if (!box || !S.drawer) return;
  if (box.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { A.pendingRender = true; return; }
  if (sheets.some(x => box.contains(x))) { A.pendingRender = true; return; }
  const i = box.contains(a) ? [...box.querySelectorAll('button')].indexOf(a) : -1; if (!fillXp(box, !box.querySelector('.xp-t.vh'))) { A.schedule(); return; }
  if (i >= 0) { const b = box.querySelectorAll('button')[i]; if (b) b.focus({ preventScroll: true }); }
};
/* 離開前檢查：有沒存的東西就先問，回傳 true 表示先不要動 */
A.blocked = function (next) {
  sheetOn(); const s = sheets.find(x => x.dirty); if (s) { s.scrollIntoView({ block: 'center', behavior: 'smooth' }); A.toast('這裡還有沒存的內容，請先存檔或取消。'); return true; }
  if (S.drawer && typeof S.drawer.guard === 'function' && S.drawer.guard(next)) return true;
  sheets.slice().forEach(x => x.shut(true)); return false;
};

/* 在原位多出一塊：接在剛剛按的那一區下面。刪除前再問一次、改名稱、寫重點、貼紀錄、比對版本、LINE 文字都用它。
   打開期間整頁先不重畫，打到一半的字不會被別人的更新洗掉；關掉後再補畫 */
const HOSTS = '.sht-f,.tdo,.tl-r,.rowx,.evt-i,.kpr,.ag-t,.dec,.file,.stepl>div,.mv-r,.pl-f,.doc-btns,.xp-f,.nm-a,.toolbar,.page-h,.tdo-h,.ch,.ag-h,.kp-mh,.sec>h4,.adm-r,.fld,tr';
const sheets = [];
const sheetOn = A.sheetOn = () => { for (let i = sheets.length - 1; i >= 0; i--) if (!sheets[i].isConnected) sheets.splice(i, 1); return sheets.length > 0; };
A.holdAt = function (el, host) {
  if (!host) { const t = evt() || document.activeElement; host = t && t.closest && t.closest('#view') ? t.closest(HOSTS) : null; }
  sheetOn(); const inside = sheets.length && host && sheets[sheets.length - 1].contains(host); if (!inside) sheets.slice().forEach(x => x.shut(true));
  const w = after(host, el); el.dirty = false; el.addEventListener('input', () => { el.dirty = true; }); sheets.push(el);
  el.shut = quick => { const i = sheets.indexOf(el); if (i < 0) return; sheets.splice(i, 1); const end = () => { w.remove(); if (!sheetOn() && A.pendingRender) { A.pendingRender = false; A.render(); } else if (!sheetOn()) A.schedule(); }; if (quick) w.remove(); else A.fx.fold(el, end); };
  A.fx.unfold(el, 180); const r = el.getBoundingClientRect(); if (r.top < topGap() || r.bottom > innerHeight - 20) el.scrollIntoView({ block: r.height > innerHeight * .7 ? 'start' : 'center', behavior: A.fx.on() ? 'smooth' : 'auto' });
  return el.shut;
};
A.sheet = function (title, sub, body, foot, host) {
  const el = h('section', { class: 'sht', role: 'group', 'aria-label': title }), close = () => el.shut();
  el.append(h('div', { class: 'sht-h' }, h('h4', null, title), sub ? h('small', null, sub) : ''), h('div', { class: 'sht-b' }, body), h('div', { class: 'sht-f' }, foot(close))); A.holdAt(el, host); return close;
};
A.confirm = function (title, msg, yes, onYes, danger, no, host) {
  const el = h('div', { class: 'askl', role: 'alertdialog', 'aria-label': title }), ok = h('button', { class: 'btn sm ' + (danger ? 'danger' : 'solid'), type: 'button', onclick: () => { el.shut(true); onYes(); } }, yes || '確定');
  el.append(h('span', null, h('b', null, title), msg ? ' ' + msg : ''), h('button', { class: 'btn sm', type: 'button', onclick: () => el.shut() }, no || '取消'), ok); A.holdAt(el, host); ok.focus({ preventScroll: true });
};
A.prompt = function (title, ph, onOk, def) {
  const inp = h('input', { class: 'in sm', placeholder: ph || '', value: def || '', id: 'prompt-in', 'aria-label': title }), el = h('div', { class: 'askl' });
  const ok = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } el.shut(true); onOk(v); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) ok(); });
  el.append(h('b', null, title), inp, h('button', { class: 'btn sm', type: 'button', onclick: () => el.shut() }, '取消'), h('button', { class: 'btn sm solid', type: 'button', onclick: ok }, '確定')); A.holdAt(el); inp.focus({ preventScroll: true });
};
/* 頁首按鈕底下的下拉選單 */
A.pop = function (btn, id, kids, label) {
  const old = document.getElementById(id); if (old) { old.remove(); return null; }
  const box = h('div', { id, class: 'mebox', role: 'dialog', 'aria-label': label });
  const close = () => { box.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esc); };
  const out = e => { if (!box.contains(e.target) && !btn.contains(e.target)) close(); }, esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); btn.focus(); } };
  box.append(...[].concat(kids(close))); document.body.append(box);
  const r = btn.getBoundingClientRect(), w = box.offsetWidth, vw = document.documentElement.clientWidth;
  box.style.top = (r.bottom + 6) + 'px'; box.style.left = Math.max(12, Math.min(r.right - w, vw - w - 12)) + 'px'; A.fx.anim(box, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 140 });
  setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', esc); }, 0); return close;
};
let toastT = 0;
A.toast = function (msg) { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2800); };

/* 欄位：失焦或按 Enter 才存，避免共編時一直覆寫 */
A.field = function (label, input, top) { return h('div', { class: 'fld' + (top ? ' top' : '') }, h('label', null, label), input); };
A.inp = function (val, onSave, attrs) {
  const e = h(attrs && attrs.multi ? 'textarea' : 'input', Object.assign({ class: 'in' + (attrs && attrs.sm ? ' sm' : '') }, attrs && attrs.type ? { type: attrs.type } : {}, attrs && attrs.ph ? { placeholder: attrs.ph } : {}, attrs && attrs.id ? { id: attrs.id } : {}));
  e.value = val == null ? '' : val;
  if (!S.canWrite || (attrs && attrs.ro)) e.disabled = true;
  const go = () => { const v = attrs && attrs.type === 'number' ? (e.value === '' ? null : Number(e.value)) : e.value.trim(); if (String(v ?? '') !== String(val ?? '')) { val = v; onSave(v); } };
  e.addEventListener('change', go);
  if (!(attrs && attrs.multi)) e.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing) e.blur(); });
  return e;
};
A.sel = function (val, options, onSave, attrs) {
  const e = h('select', { class: 'in' + (attrs && attrs.sm ? ' sm' : ''), id: attrs && attrs.id });
  options.forEach(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; e.append(h('option', { value: v, selected: String(v) === String(val ?? '') ? true : null }, t)); });
  if (!S.canWrite || (attrs && attrs.ro)) e.disabled = true;
  e.addEventListener('change', () => onSave(e.value));
  return e;
};
A.peopleOpts = (blank) => [['', blank || '未指派'], ...S.people.map(p => [p.id, p.name])];

/* ---------- 全站搜尋 ---------- */
let shutSr = null;
A.closeSearch = () => { if (shutSr) shutSr(); };
A.openSearch = function () {
  if (shutSr) { const i = document.getElementById('search-in'); if (i) { i.focus(); i.select(); } return; }
  const y = window.scrollY, box = h('section', { class: 'sr', 'aria-label': '搜尋' });
  const inp = h('input', { placeholder: '會議、決議、議題、公文、工項、草案條文', id: 'search-in', 'aria-label': '搜尋', autocomplete: 'off' });
  const list = h('div', { class: 'srl' });
  shutSr = () => { shutSr = null; box.remove(); document.body.classList.remove('srch'); window.scrollTo(0, y); };
  // 會議紀錄全文平常不載入，打開搜尋時才讀一次
  if (!A.minAll && !A.minAllLoad) { A.minAllLoad = true; A.qAll('minutes').then(l => { A.minAll = l; if (document.body.contains(list)) run(); }).catch(() => { A.minAllLoad = false; }); }
  const run = () => {
    const q = inp.value.trim().toLowerCase(); list.replaceChildren(); if (!q) { return; }
    const hit = (t) => t && String(t).toLowerCase().includes(q);
    const res = [];
    const snip = s => { const k = s.toLowerCase().indexOf(q); return (k > 24 ? '…' : '') + s.slice(Math.max(0, k - 24), k + 48) + (k + 48 < s.length ? '…' : ''); };
    // [類別, 名稱, 說明, 打開, 日期]
    S.meetings.forEach(m => { const mi = m.minutes || {}; const dec = (mi.decisions || []).map(x => x.text).join(' '), f = [mi.summary, dec, m.place].find(hit); if (hit(m.title) || f) res.push(['會議', m.title || '未命名會議', snip(String(f || mi.summary || dec || '')), () => A.openDrawer('meeting', m.id), m.date]); });
    S.issues.forEach(i => { const nt = Object.values(i.notes || {}).join(' ') + ' ' + ((i.ag || {}).stance || '') + ' ' + (i.talks || []).map(t => t.text || '').join(' '); if (hit(i.name) || hit(nt) || hit('議題 ' + i.no)) res.push(['議題', i.no + (i.name ? '　' + i.name : ''), hit(nt) ? snip(nt) : i.group || '', () => A.openDrawer('issue', i.id), i.summaryDue]); });
    S.tasks.forEach(t => { if (hit(t.title) || hit(t.note)) res.push([A.isExt(t) ? A.EXT_CAT : '工項', t.title, A.isExt(t) ? A.exWhen(t) : t.note || '', () => A.openDrawer('task', t.id), t.due || t.start]); });
    S.letters.forEach(l => { if (hit(l.subject) || hit(l.no)) res.push(['公文', l.subject || l.no, (l.kind || '') + ' ' + (l.no || ''), () => A.openDrawer('letter', l.id), l.date]); });
    (A.minAll || []).forEach(v => { const p = (v.paras || []).find(x => hit(x)); if (!p) return; const mt = A.byId('meetings', v.meeting); res.push(['會議紀錄', (mt ? mt.title || '會議' : '會議') + '，第 ' + v.ver + ' 版', snip(p), () => A.viewMinutes(mt || { id: v.meeting }, v.ver, 'full'), mt && mt.date]); });
    (S.events || []).forEach(e => { if (hit(e.title) || hit(e.detail)) res.push(['大事紀', e.title || '', (e.detail || '').slice(0, 60), () => A.openDrawer('event', e.id), e.date]); });
    (S.plan_updates || []).forEach(u => { if (hit(u.no) || hit(u.newText) || hit(u.oldText) || hit(u.srcName) || hit(u.srcOrg)) { const f = [u.newText, u.oldText, u.srcName, u.srcOrg].find(hit) || ''; res.push(['草案修訂', u.no + '　' + String(u.section || '').split('／')[0] + (u.kind ? '，' + u.kind : ''), snip(String(f)), () => A.openDrawer('planrow', u.id)]); } });
    (S.contacts || []).forEach(c => { if (hit(c.name) || hit(c.org) || hit(c.note)) res.push(['聯絡人', c.name || '', [c.org, c.title, c.phone].filter(Boolean).join('　'), () => A.openDrawer('contact', c.id)]); });
    S.reviews.forEach(r => { if (hit(r.opinion) || hit(r.response) || hit(r.who)) res.push(['審查意見', (r.report || '審查意見') + (r.who ? '，' + r.who : ''), snip(String([r.opinion, r.response].find(hit) || r.opinion || '')), () => A.openDrawer('review', r.id)]); });
    (S.duties || []).forEach(x => { if (hit(x.name) || hit(x.note) || hit(x.evid)) res.push(['契約事項', x.name || '', [x.qty ? x.qty + (x.unit || '') : '', x.note].filter(Boolean).join('　'), () => A.openDrawer('duty', x.id), x.due]); });
    if (!res.length) { list.append(h('div', { class: 'empty' }, '找不到「' + inp.value.trim() + '」。')); return; }
    const MAX = 40; list.append(h('p', { class: 'src srn' }, res.length > MAX ? '找到 ' + res.length + ' 筆，先列前 ' + MAX + ' 筆；多打幾個字會更準。' : '找到 ' + res.length + ' 筆'));
    res.slice(0, MAX).forEach(([k, t, sub, fn, d]) => list.append(h('button', { type: 'button', onclick: () => { A.closeSearch(); fn(); } }, h('small', null, k), h('span', null, t, sub && sub.trim() ? h('em', null, sub) : ''), h('time', null, d ? A.roc(d) : ''))));
  };
  inp.addEventListener('input', run);
  box.append(h('div', { class: 'srb' }, inp, h('button', { class: 'btn', type: 'button', onclick: () => A.closeSearch() }, '關閉')), list);
  document.body.classList.add('srch'); A.$('.hdr').after(box); window.scrollTo(0, 0); run(); inp.focus();
};

/* 新增：在按鈕底下直接選，選好就在清單裡多一列並展開 */
A.openAdd = function () {
  if (!S.canWrite) { A.toast('你目前只有檢視權限。'); return; }
  A.pop(A.$('#addBtn'), 'addBox', close => [['工項', () => A.newTask()], ['會議', () => A.newMeeting()], ['公文', () => A.newLetter()], ['審查意見', () => A.newReview()], ['大事紀', () => A.addEvent({ date: A.today(), title: '', detail: '', src: { kind: 'manual' } }, true)], ['契約事項', () => A.newDuty()]]
    .map(([t, fn]) => h('button', { type: 'button', onclick: () => { close(); if (!A.blocked(fn)) fn(); } }, t)), '新增');
};

/* CSV 匯出（Excel 可直接開） */
A.exportCSV = async function (name, rows) {
  const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const text = '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  if (!A.downloads) { A.toast('這個檢視無法下載檔案。'); return; }
  try { await A.downloads.save({ filename: name + '.csv', data: text }); } catch (e) { if (!e || e.code !== 'declined') A.toast('匯出失敗：' + ((e && e.message) || '')); }
};

/* 更新提示：自己存檔顯示「已儲存」，別人改了資料跳通知卡 */
const myDel = new Set();
let savedT = 0;
A.saved = function () { clearTimeout(savedT); savedT = setTimeout(() => { if (!document.querySelector('.toast')) A.toast('已儲存'); }, 250); };
const COLL_LB = { tasks: '工項', meetings: '會議', issues: '議題', letters: '公文', reviews: '審查意見', people: '成員', contacts: '聯絡人', events: '大事紀', duties: '契約事項', plan_updates: '草案修訂' };
const KIND = { tasks: 'task', meetings: 'meeting', issues: 'issue', letters: 'letter', reviews: 'review', contacts: 'contact', events: 'event', duties: 'duty', plan_updates: 'planrow' };
const recName = d => (d && (d.title || d.name || d.subject || d.no)) || '';
let noteQ = [], noteT = 0;
A.noteChanges = function (c, snap, prev) {
  if (!snap || typeof snap.docChanges !== 'function' || !COLL_LB[c]) return;
  snap.docChanges().forEach(ch => {
    const id = ch.doc.id, d = ch.doc.data() || {};
    if (ch.doc.metadata && ch.doc.metadata.hasPendingWrites) return;
    if (ch.type === 'removed') { if (myDel.has(c + '/' + id)) { myDel.delete(c + '/' + id); return; } noteQ.push({ c, id, type: 'removed', name: recName(d), by: null }); return; }
    if (!d.updatedBy || d.updatedBy === S.myUid) return;
    const old = (prev || []).find(x => x.id === id);
    noteQ.push({ c, id, type: ch.type === 'added' ? 'added' : 'modified', name: recName(d), by: d.updatedBy, st: old && d.status && old.status !== d.status ? d.status : '', dt: c === 'meetings' && old && d.date && old.date !== d.date ? d.date : '' });
  });
  clearTimeout(noteT); noteT = setTimeout(flushNotes, 1200);
};
async function flushNotes() {
  const q = noteQ; noteQ = []; if (!q.length) return;
  const groups = {}; q.forEach(n => { const k = (n.by || '-') + '|' + n.c + '|' + n.type; (groups[k] = groups[k] || []).push(n); });
  const ids = [...new Set(q.map(n => n.by).filter(Boolean))]; if (ids.length) await A.profiles(ids);
  Object.values(groups).forEach(g => {
    const n = g[0], who = n.by ? (A.profName(n.by) || '有人') : '', lb = COLL_LB[n.c], verb = n.type === 'added' ? '新增了' : n.type === 'removed' ? '刪除了' : '更新了';
    let txt;
    if (g.length > 1) txt = (who || '有人') + ' ' + verb + ' ' + g.length + ' 筆' + lb;
    else if (n.type === 'removed') txt = lb + '「' + n.name + '」已被刪除';
    else txt = who + ' ' + verb + lb + '「' + n.name + '」' + (n.st ? '，狀態改為「' + n.st + '」' : '') + (n.dt ? '，日期改為 ' + A.md(n.dt) : '');
    A.notify(txt, who, g.length === 1 && n.type !== 'removed' && KIND[n.c] ? () => A.openDrawer(KIND[n.c], n.id) : null);
  });
}
A.notify = function (txt, who, onOpen) {
  let box = document.getElementById('notes'); if (!box) { box = h('div', { id: 'notes', class: 'notes', 'aria-live': 'polite' }); document.body.append(box); }
  const x = h('button', { class: 'x', type: 'button', 'aria-label': '關閉通知' }, '×');
  const card = h('div', { class: 'note' + (onOpen ? ' go' : '') }, h('div', { style: 'min-width:0' }, txt), x);
  const close = () => { card.classList.add('out'); setTimeout(() => card.remove(), 200); };
  x.addEventListener('click', e => { e.stopPropagation(); close(); });
  if (onOpen) card.addEventListener('click', () => { close(); onOpen(); });
  box.append(card); while (box.children.length > 4) box.firstChild.remove();
  let t = setTimeout(close, 8000);
  card.addEventListener('mouseenter', () => clearTimeout(t)); card.addEventListener('mouseleave', () => { t = setTimeout(close, 3000); });
};

/* 通知中心：最近 7 天誰改了哪一筆（讀各筆的 updatedAt／updatedBy） */
const SEEN_K = 'gt-seen';
const getSeen = () => { try { return localStorage.getItem(SEEN_K) || ''; } catch (_) { return ''; } };
const setSeen = v => { try { localStorage.setItem(SEEN_K, v); } catch (_) {} };
if (!getSeen()) setSeen(new Date().toISOString());
A.recent = function () {
  const from = new Date(Date.now() - 7 * 864e5).toISOString(), out = [];
  Object.keys(COLL_LB).forEach(c => (S[c] || []).forEach(d => { if (d.updatedAt && d.updatedAt >= from) out.push({ c, id: d.id, at: d.updatedAt, by: d.updatedBy || null, name: recName(d) }); }));
  return out.sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 60);
};
A.renderBell = function () {
  const n = A.$('#bellN'); if (!n) return;
  const seen = getSeen(), k = A.recent().filter(x => x.at > seen && x.by && x.by !== S.myUid).length;
  n.hidden = !k; n.textContent = k > 99 ? '99+' : String(k); A.$('#bellBtn').hidden = !k; // 有沒看過的才出現
};
const unseen = () => { const seen = getSeen(); return A.recent().filter(x => x.at > seen && x.by && x.by !== S.myUid).length; };
const ago = iso => { const t = (Date.now() - Date.parse(iso)) / 1000; if (t < 60) return '剛剛'; if (t < 3600) return Math.floor(t / 60) + ' 分鐘前'; if (t < 86400) return Math.floor(t / 3600) + ' 小時前'; const d = new Date(iso); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
A.openBell = async function () {
  const old = document.getElementById('bellPop'); if (old) { old.remove(); return; }
  const list = A.recent(), seen = getSeen();
  await A.profiles([...new Set(list.map(x => x.by).filter(Boolean))]);
  const pop = h('div', { id: 'bellPop', class: 'bellpop', role: 'dialog', 'aria-label': '最近更新' });
  const outside = e => { if (!pop.contains(e.target) && !e.target.closest('#bellBtn')) close(); };
  const esc = e => { if (e.key === 'Escape') close(); };
  const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', esc); };
  pop.append(h('div', { class: 'bh2' }, h('b', null, '最近 7 天的更新'), h('small', null, list.length + ' 筆')));
  const ul = h('div', { class: 'bl' });
  if (!list.length) ul.append(h('div', { class: 'muted', style: 'padding:16px' }, '最近 7 天沒有更新'));
  list.forEach(x => {
    const mine = !!x.by && x.by === S.myUid, who = mine ? '你' : (x.by && A.profName(x.by)) || '有人', unread = !mine && !!x.by && x.at > seen;
    ul.append(h('button', { type: 'button', class: 'bi' + (unread ? ' un' : ''), onclick: () => { close(); if (KIND[x.c]) A.openDrawer(KIND[x.c], x.id); else if (A.go) A.go('admin'); } },
      h('span', { class: 'bt' }, who + ' 更新了' + COLL_LB[x.c] + '「' + (x.name || '未命名') + '」', h('small', null, ago(x.at))), unread ? h('i', { class: 'dot' }) : ''));
  });
  pop.append(ul); document.body.append(pop);
  const bell = A.$('#bellBtn'), r = (bell.hidden ? A.$('#meBtn') : bell).getBoundingClientRect(); // 靠按鈕右緣對齊，不超出畫面左右
  const w = pop.offsetWidth, vw = document.documentElement.clientWidth;
  pop.style.top = (r.bottom + 8) + 'px'; pop.style.left = Math.max(12, Math.min(r.right - w, vw - w - 12)) + 'px';
  setSeen(new Date().toISOString()); A.renderBell();
  setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', esc); }, 0);
};
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#bellBtn')) A.openBell(); });
/* 開著過夜：日期一換就重畫，今天線會從昨天走到今天 */
let dayNow = A.today();
const newDay = () => { if (dayNow === A.today()) return; dayNow = A.today(); A.render(); };
setInterval(() => { A.renderBell(); newDay(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });

/* Word 檔（.docx）：用 JSZip 自己組 OOXML；中文字型設標楷體（eastAsia），英數 Times New Roman */
A.loadScript = src => new Promise((ok, no) => { if (src in loadedJs) return loadedJs[src].then(ok, no); const s = document.createElement('script'); loadedJs[src] = new Promise((a, b) => { s.onload = a; s.onerror = b; }); s.src = src; document.head.append(s); loadedJs[src].then(ok, no); });
const loadedJs = {};
const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const xe = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const wruns = (text, o) => String(text == null ? '' : text).split('\n').map((ln, i) => (i ? '<w:r><w:br/></w:r>' : '') + '<w:r><w:rPr>' + (o.b ? '<w:b/><w:bCs/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz * 2 + '"/><w:szCs w:val="' + o.sz * 2 + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xe(ln) + '</w:t></w:r>').join('');
const wpara = (text, o = {}) => '<w:p><w:pPr>' + (o.keep ? '<w:keepNext/>' : '') + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="' + (o.line || 300) + '" w:lineRule="auto"/>' + (o.left ? '<w:ind w:left="' + o.left + '" w:hanging="' + (o.hanging || 0) + '"/>' : '') + '<w:jc w:val="' + (o.align || 'both') + '"/></w:pPr>' + wruns(text, o) + '</w:p>';
const wtbl = (widths, rows, o = {}) => {
  const W = widths.reduce((a, b) => a + b, 0);
  const bd = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => '<w:' + k + ' w:val="single" w:sz="6" w:space="0" w:color="000000"/>').join('') + '</w:tblBorders>';
  const hdr = '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>';
  return '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/><w:jc w:val="center"/>' + bd + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + widths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' +
    rows.map((r, ri) => {
      const head = ri === 0 && o.header;
      const trPr = '<w:trPr>' + (head ? '<w:tblHeader/><w:cantSplit/>' : '') + (!head && o.rowH ? '<w:trHeight w:val="' + o.rowH + '" w:hRule="atLeast"/>' : '') + '</w:trPr>';
      if (r && r.span !== undefined) return '<w:tr>' + trPr + '<w:tc><w:tcPr><w:tcW w:w="' + W + '" w:type="dxa"/><w:gridSpan w:val="' + widths.length + '"/>' + hdr + '</w:tcPr>' + wpara(r.span, { b: true, sz: o.sz, align: 'left', after: 0 }) + '</w:tc></w:tr>';
      return '<w:tr>' + trPr + r.map((c, ci) => { const cc = c !== null && typeof c === 'object' ? c : { t: c };
        return '<w:tc><w:tcPr><w:tcW w:w="' + widths[ci] + '" w:type="dxa"/>' + (head ? hdr : '') + '<w:vAlign w:val="' + (head || o.rowH ? 'center' : 'top') + '"/></w:tcPr>' + String(cc.t == null ? '' : cc.t).split('\n').map(ln => wpara(ln, { sz: o.sz, b: head, align: cc.align || (head ? 'center' : 'both'), after: 0 })).join('') + '</w:tc>'; }).join('') + '</w:tr>';
    }).join('') + '</w:tbl>' + wpara('', { after: 0 });
};
A.docx = { para: wpara, tbl: wtbl };
A.makeDocx = async function (filename, bodyXml, o = {}) {
  if (!A.downloads) { A.toast('這個檢視無法下載檔案。'); return; }
  try { await A.loadScript(JSZIP); } catch (_) { A.toast('Word 產生工具載入失敗，請確認網路後再試。'); return; }
  const z = new window.JSZip(), font = o.font || '標楷體', sz = (o.sz || 14) * 2;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  z.file('[Content_Types].xml', XH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
  z.file('_rels/.rels', XH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', XH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
  z.file('word/styles.xml', XH + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="' + font + '" w:cs="Times New Roman"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:lang w:val="en-US" w:eastAsia="zh-TW"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>');
  const fr = t => '<w:r><w:rPr><w:sz w:val="20"/></w:rPr>' + t + '</w:r>';
  z.file('word/footer1.xml', XH + '<w:ftr ' + NS + '><w:p><w:pPr><w:jc w:val="center"/></w:pPr>' + fr('<w:fldChar w:fldCharType="begin"/>') + fr('<w:instrText xml:space="preserve"> PAGE </w:instrText>') + fr('<w:fldChar w:fldCharType="separate"/>') + fr('<w:t>1</w:t>') + fr('<w:fldChar w:fldCharType="end"/>') + '</w:p></w:ftr>');
  const land = !!o.landscape;
  z.file('word/document.xml', XH + '<w:document ' + NS + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + bodyXml + '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="' + (land ? 16838 : 11906) + '" w:h="' + (land ? 11906 : 16838) + '"' + (land ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>');
  const blob = await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  try { await A.downloads.save({ filename, data: blob }); } catch (e) { if (!e || e.code !== 'declined') A.toast('下載失敗：' + ((e && e.message) || '')); }
};
A.money = n => Math.round(Number(n) || 0).toLocaleString('zh-TW');

/* 查詢：只撈需要的資料（會議紀錄全文不常駐，用到才讀） */
A.qWhere = async function (coll, field, val) {
  if (!db) return (S[coll] || []).filter(x => x[field] === val).map(x => Object.assign({}, x));
  const snap = await db.collection(coll).where(field, '==', val).get();
  return snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
};
A.qAll = async function (coll) {
  if (!db) return (S[coll] || []).map(x => Object.assign({}, x));
  const snap = await db.collection(coll).get();
  return snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
};
/* 讀出會議紀錄全文：Word（.docx）、PDF、文字檔 → 段落陣列 */
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', PDFW = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const CJK = '\\u3000-\\u303f\\u3400-\\u9fff\\uff00-\\uffef';
const cjkSp = new RegExp('([' + CJK + ']) +(?=[' + CJK + '])', 'g');
const normP = s => String(s || '').replace(/[ 　]/g, ' ').replace(/[ \t]+/g, ' ').replace(cjkSp, '$1').trim();
A.textToParas = t => String(t || '').replace(/\r/g, '').split(/\n+/).map(normP).filter(Boolean);
A.extractText = async function (file) {
  const ext = ((file.name || '').match(/\.(\w+)$/) || [])[1] || '';
  if (/^docx$/i.test(ext)) {
    await A.loadScript(JSZIP);
    const zip = await window.JSZip.loadAsync(file), f = zip.file('word/document.xml');
    if (!f) throw new Error('讀不到 Word 內容，請確認是 .docx 檔');
    const xml = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', out = [];
    for (const p of xml.getElementsByTagNameNS(W, 'p')) {
      let s = '';
      const walk = n => { for (const c of n.childNodes) { if (c.nodeType !== 1) continue; const ln = c.localName;
        if (ln === 't') s += c.textContent; else if (ln === 'tab') s += ' '; else if (ln === 'br' || ln === 'cr') s += '\n';
        else if (ln !== 'p' && ln !== 'delText' && ln !== 'instrText') walk(c); } };
      walk(p); s.split('\n').forEach(x => { x = normP(x); if (x) out.push(x); });
    }
    return out;
  }
  if (/^pdf$/i.test(ext)) {
    await A.loadScript(PDFJS); const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = PDFW;
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, lines = [];
    for (let n = 1; n <= pdf.numPages; n++) { const tc = await (await pdf.getPage(n)).getTextContent(); let cur = '';
      tc.items.forEach(it => { cur += it.str; if (it.hasEOL) { lines.push(cur); cur = ''; } }); if (cur) lines.push(cur); }
    // PDF 每行都斷開，依「句尾標點」與「一、（一）1.」這類項目開頭把行接回段落
    const head = /^([（(]?[一二三四五六七八九十]+[）)、]|[0-9０-９]+[.、．)]|[（(][0-9０-９]+[）)])/, out = []; let buf = '';
    lines.map(normP).filter(Boolean).forEach(l => { if (buf && head.test(l)) { out.push(buf); buf = ''; } buf += l; if (/[。：；！？」』）)]$/.test(l)) { out.push(buf); buf = ''; } });
    if (buf) out.push(buf);
    if (!out.length) throw new Error('這份 PDF 讀不到文字（可能是掃描檔），請改傳 Word 或貼上文字');
    return out;
  }
  if (/^(txt|md)$/i.test(ext)) return A.textToParas(await file.text());
  if (/^doc$/i.test(ext)) throw new Error('舊版 .doc 讀不到，請在 Word 另存成 .docx 再上傳');
  throw new Error('只支援 Word（.docx）、PDF 與文字檔');
};
/* 讀出 Word 表格（審查意見匯入用）：表格→列→儲存格；橫向合併記欄寬，縱向合併沿用上一列的內容 */
A.docxTables = async function (file) {
  await A.loadScript(JSZIP);
  const zip = await window.JSZip.loadAsync(file), f = zip.file('word/document.xml');
  if (!f) throw new Error('讀不到 Word 內容，請確認是 .docx 檔');
  const xml = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (n, ln) => [...n.childNodes].filter(c => c.nodeType === 1 && c.localName === ln);
  const val = el => el.getAttributeNS(W, 'val') || el.getAttribute('w:val');
  const ptext = p => { let s = ''; const walk = n => { for (const c of n.childNodes) { if (c.nodeType !== 1) continue; const ln = c.localName;
    if (ln === 't') s += c.textContent; else if (ln === 'tab') s += ' '; else if (ln === 'br' || ln === 'cr') s += '\n'; else if (ln !== 'delText' && ln !== 'instrText') walk(c); } }; walk(p); return s; };
  const out = [];
  for (const tbl of [...xml.getElementsByTagNameNS(W, 'tbl')]) {
    if (tbl.parentNode && tbl.parentNode.localName === 'tc') continue;
    const rows = [], above = [];
    kids(tbl, 'tr').forEach(tr => {
      const row = []; let col = 0;
      kids(tr, 'tc').forEach(tc => {
        const pr = kids(tc, 'tcPr')[0], gs = pr && kids(pr, 'gridSpan')[0], vm = pr && kids(pr, 'vMerge')[0];
        const span = gs ? Number(val(gs)) || 1 : 1;
        let t = kids(tc, 'p').map(p => ptext(p).split('\n').map(normP).filter(Boolean).join('\n')).filter(Boolean).join('\n');
        if (vm && val(vm) !== 'restart') t = above[col] || '';
        row.push({ t, span, col }); for (let k = 0; k < span; k++) above[col + k] = t; col += span;
      });
      rows.push(row);
    });
    if (rows.length) out.push(rows);
  }
  return out;
};
/* 複製文字：先用剪貼簿，不行就選取後複製；都不行請使用者自己選取 */
A.copyText = async function (text, ta) {
  try { await navigator.clipboard.writeText(text); A.toast('已複製，可以貼到 LINE 了。'); return true; } catch (_) {}
  try { if (ta) { ta.focus(); ta.select(); } if (document.execCommand('copy')) { A.toast('已複製，可以貼到 LINE 了。'); return true; } } catch (_) {}
  A.toast('這個瀏覽器不允許自動複製，請直接選取文字複製（手機長按）。'); return false;
};
/* 比對兩版：先找相同段落（LCS），中間剩下的刪除／新增段落依相似度配成「修改」 */
const bigr = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.substr(i, 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
const simil = (a, b) => { if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0; const x = bigr(a), y = bigr(b); let c = 0; x.forEach((v, k) => { if (y.has(k)) c += Math.min(v, y.get(k)); }); return 2 * c / (a.length + b.length - 2); };
const lcsTable = (a, b) => { const n = a.length, m = b.length, L = []; for (let i = 0; i <= n; i++) L.push(new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); return L; };
A.diffParas = function (a, b) {
  a = a || []; b = b || []; const ops = [];
  if (a.length * b.length > 4e6) { a.forEach(x => ops.push({ t: 'del', a: x })); b.forEach(x => ops.push({ t: 'add', b: x })); return ops; }
  const L = lcsTable(a, b); let i = 0, j = 0, dels = [], adds = [];
  const flush = () => { const used = new Set();
    dels.forEach(d => { let best = -1, bs = 0.45; adds.forEach((ad, k) => { if (used.has(k)) return; const sc = simil(d, ad); if (sc > bs) { bs = sc; best = k; } });
      if (best >= 0) { used.add(best); ops.push({ t: 'mod', a: d, b: adds[best] }); } else ops.push({ t: 'del', a: d }); });
    adds.forEach((ad, k) => { if (!used.has(k)) ops.push({ t: 'add', b: ad }); }); dels = []; adds = []; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { flush(); ops.push({ t: 'same', a: a[i], b: b[j] }); i++; j++; }
    else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) { adds.push(b[j]); j++; }
    else { dels.push(a[i]); i++; }
  }
  flush(); return ops;
};
A.diffChars = function (a, b) {
  if (a.length * b.length > 1.6e6) return [{ t: 'del', s: a }, { t: 'add', s: b }];
  const L = lcsTable(a, b), out = [], push = (t, c) => { const l = out[out.length - 1]; if (l && l.t === t) l.s += c; else out.push({ t, s: c }); };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) { push('add', b[j]); j++; }
    else { push('del', a[i]); i++; }
  }
  return out;
};
A.diffStats = ops => ({ add: ops.filter(o => o.t === 'add').length, del: ops.filter(o => o.t === 'del').length, mod: ops.filter(o => o.t === 'mod').length });

A.boot = boot;
})();
