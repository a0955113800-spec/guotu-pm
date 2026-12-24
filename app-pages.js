/* 國土通檢專案控管：各頁面，以及點開一筆時在原位展開的內容 */
(function () {
'use strict';
const A = window.APP, S = A.S, h = A.h;
const STATUS = ['未開始', '進行中', '待確認', '完成'];
const CATS = ['交付文件', '會議', '議題導讀', '文宣與紀錄', '行政', '其他'];
const MSTATUS = ['規劃中', '已排定', '已開會', '紀錄完成'];
const ISTATUS = ['未開始', '閱讀中', '摘要完成', '已導讀'];
const GROUPS = ['各界關切與永續目標', '成長管理策略', '計畫體系及引導管制', '國土功能分區劃定', '其餘個別議題'];
const COUNTIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
const DEF_DELIV = [
  { key: 'plan', name: '工作計畫書', day: 10, copies: 5, pay: 20 },
  { key: 'mid', name: '期中報告', day: 350, copies: 10, pay: 30 },
  { key: 'final', name: '期末報告', day: 650, copies: 10, pay: 30 },
  { key: 'summary', name: '總結報告', day: 715, copies: null, pay: 20, note: '初稿；核定後 15 天交定稿 5 份＋光碟 5 片' }
];
const ic = A.icon;
const I_ARROW = '<path d="M7 17L17 7M9 7h8v8"/>', I_CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', I_ALERT = '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.3"/>';

/* ---------- 計算 ---------- */
const today = () => A.today();
A.deliverables = () => (S.project.deliverables && S.project.deliverables.length ? S.project.deliverables : DEF_DELIV);
A.totalDays = () => S.project.totalDays || 730;
A.delivDue = d => S.project.startDate ? A.addDays(S.project.startDate, d.day - 1) : null;
A.delivStatus = d => (S.project.delivStatus && S.project.delivStatus[d.key]) || '未提送';
A.dayNo = () => S.project.startDate ? A.diff(today(), S.project.startDate) + 1 : null;
const types = () => (S.templates.types || []);
A.typeOf = id => types().find(t => t.id === id);
A.quotaTotal = () => types().reduce((a, t) => a + (Number(t.quota) || 0), 0);
const held = m => m.status === '已開會' || m.status === '紀錄完成';
A.heldCount = () => S.meetings.filter(m => held(m) && (Number((A.typeOf(m.type) || {}).quota) || 0) > 0).length;
A.prep = function (m) {
  const t = A.typeOf(m.type); const steps = (t && t.steps) || []; const td = today();
  let firstOpen = true;
  return steps.map(s => {
    const due = m.date ? A.backWorkdays(m.date, Number(s.offset) || 0) : null;
    const done = m.prep && m.prep[s.id];
    let st = 'idle';
    if (done) st = 'ok'; else if (due && due < td && !held(m)) st = 'late'; else if (firstOpen) st = 'now';
    if (!done) firstOpen = false;
    return { id: s.id, name: s.name, offset: s.offset, due, done, st };
  });
};
// 改狀態時一併記下哪一天完成；改回未完成就清掉
const stP = s => ({ status: s, doneAt: s === '完成' ? today() : '' });
const PROJ = patch => A.putConfig('project', Object.assign({}, S.project, patch));
const setPrep = (m, sid, on) => { const p = Object.assign({}, (A.byId('meetings', m.id) || m).prep || {}); if (on) p[sid] = { at: new Date().toISOString(), by: S.myUid || null, who: A.meId() || null }; else delete p[sid]; return A.patch('meetings', m.id, { prep: p }); };
// 日期過了，但還沒標記開完的會議
A.meetPending = () => S.meetings.filter(m => m.date && m.date < today() && !held(m));
/* 要處理的事：工項、會議、會前步驟、決議、導讀摘要、公文、報告、契約事項、待索取資料，有期限的都收成同一種列。
   lim 看到哪一天；mine 只看我負責的；wide 連全案期程和會議一起列
   main＝[按鈕, 做什麼, 復原, 完成數代號]；take＝還沒有人負責時的「我來」；move＝改期限 */
A.todo = function (lim, o) {
  o = o || {}; const td = today(), me = A.meId(), w = S.canWrite, out = [], who = ids => ids.map(A.pname).filter(Boolean).join('、');
  const add = x => { if (!x.d || x.d > lim || (o.mine && !x.me)) return; if (!w) x.main = x.take = x.move = null; if (!me || x.who || !x.own) x.take = null; out.push(x); };
  A.ours().forEach(t => { if (t.status === '完成') return; const id = t.id, os = t.owners || [];
    add({ k: 'task:' + id, d: t.due, t: t.title || '未命名', s: t.cat === '其他' ? '' : t.cat, own: true, who: who(os), me: os.includes(me), crit: t.crit, open: () => A.openDrawer('task', id), move: nd => A.patch('tasks', id, Object.assign({ due: nd }, t.start && t.start > nd ? { start: nd } : {})),
      take: () => A.patch('tasks', id, { owners: [me] }), main: ['完成', () => A.patch('tasks', id, stP('完成')), () => A.patch('tasks', id, stP(t.status || '未開始')), 'task'] }); });
  A.meetPending().forEach(m => add({ k: 'meeting:' + m.id, d: m.date, t: m.title || '會議', s: '日期過了，還沒標記開完', open: () => A.openDrawer('meeting', m.id), move: nd => A.changeMeetingDate(m, nd),
    main: ['已開完', () => A.patch('meetings', m.id, { status: '已開會' }), () => A.patch('meetings', m.id, { status: m.status || '規劃中' }), 'meet'] }));
  S.meetings.forEach(m => { if (!m.date || m.date < td || held(m)) return; A.prep(m).forEach(p => { if (!p.done) add({ k: 'prep:' + m.id + ':' + p.id, d: p.due, t: p.name, s: (m.title || '會議') + ' ' + A.md(m.date), open: () => A.openDrawer('meeting', m.id), main: ['完成', () => setPrep(m, p.id, true), () => setPrep(m, p.id, false)] }); }); });
  allDecisions().forEach(({ m, d, i }) => { if (!d.done) add({ k: 'dec:' + m.id + ':' + i, d: d.due, t: d.text, s: (m.title || '會議') + '決議', own: true, who: A.pname(d.owner), me: !!me && d.owner === me, open: () => A.openDrawer('meeting', m.id), move: nd => patchDec(m, i, { due: nd }), take: () => patchDec(m, i, { owner: me }),
    main: ['辦結', () => patchDec(m, i, { done: true, doneAt: td }), () => patchDec(m, i, { done: false, doneAt: '' })] }); });
  S.issues.forEach(i => { if (!DONE_ST.includes(i.status)) add({ k: 'issue:' + i.id, d: i.summaryDue, t: '議題 ' + i.no + ' 導讀摘要', s: i.name || '', own: true, who: A.pname(i.reader), me: !!me && i.reader === me, open: () => A.openDrawer('issue', i.id), move: nd => A.patch('issues', i.id, { summaryDue: nd }), take: () => A.patch('issues', i.id, { reader: me }),
    main: ['完成', () => A.patch('issues', i.id, { status: '摘要完成' }), () => A.patch('issues', i.id, { status: i.status || '未開始' }), isCK(i) ? 'read' : ''] }); });
  (S.letters || []).forEach(l => { if (l.status !== '已辦結') add({ k: 'letter:' + l.id, d: l.due, t: l.subject || l.no || '公文', s: '公文', own: true, who: A.pname(l.owner), me: !!me && l.owner === me, open: () => A.openDrawer('letter', l.id), move: nd => A.patch('letters', l.id, { due: nd }), take: () => A.patch('letters', l.id, { owner: me }),
    main: ['辦結', () => A.patch('letters', l.id, { status: '已辦結' }), () => A.patch('letters', l.id, { status: l.status || '待辦' })] }); });
  A.deliverables().forEach((d, i) => { if (A.delivStatus(d) === '未提送') add({ k: 'deliv:' + d.key, d: A.delivDue(d), t: '提送' + d.name, s: '契約第 ' + (i + 1) + ' 期', open: () => A.go('contract'),
    main: S.isAdmin ? ['已提送', () => PROJ({ delivStatus: Object.assign({}, S.project.delivStatus, { [d.key]: '已提送' }) }), () => PROJ({ delivStatus: Object.assign({}, S.project.delivStatus, { [d.key]: '未提送' }) }), 'deliv'] : null }); });
  (S.duties || []).forEach(x => { if (!dutyDone(x)) add({ k: 'duty:' + x.id, d: dutyDue(x), t: x.name || '契約事項', s: '契約事項', own: true, who: A.pname(x.owner), me: !!me && x.owner === me, open: () => A.openDrawer('duty', x.id), take: () => A.patch('duties', x.id, { owner: me }) }); });
  (S.plan_sources || []).forEach(x => { if (x.group === '待索取' && (x.status || '未索取') === '未索取') add({ k: 'src:' + x.id, d: x.due, t: '索取資料：' + x.name, s: '草案修訂', own: true, who: A.pname(x.owner), me: !!me && x.owner === me, open: () => A.planShowSrc(x.id), take: () => A.patch('plan_sources', x.id, { owner: me }) }); });
  if (o.wide) { S.tasks.forEach(t => { if (A.isExt(t) && !t.off && t.status !== '完成' && exB(t) >= td) add({ k: 'task:' + t.id, d: exB(t), t: exName(t), s: A.EXT_CAT + (exA(t) < exB(t) ? '，' + A.md(exA(t)) + ' 開始' : ''), crit: t.crit, open: () => A.openDrawer('task', t.id) }); });
    S.meetings.forEach(m => { if (m.date >= td && !held(m)) add({ k: 'meeting:' + m.id, d: m.date, t: m.title || '會議', s: '開會', open: () => A.openDrawer('meeting', m.id) }); }); }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (b.crit ? 1 : 0) - (a.crit ? 1 : 0)));
};
A.overdue = () => A.todo(A.addDays(today(), -1));
const lateTxt = due => { const n = A.diff(today(), due); return n > 0 ? '逾期 ' + n + ' 天' : ''; };
const leftTxt = due => { if (!due) return ''; const td = today(); if (due < td) return lateTxt(due); if (due === td) return '今天到期'; return '剩 ' + A.workdaysBetween(td, due) + ' 個工作天'; };

const gapTxt = d => { const n = A.diff(d, today()); return n < 0 ? '逾 ' + -n + ' 天' : n === 0 ? '今天' : n === 1 ? '明天' : n + ' 天'; };
const S_MINE = 'gt-mine'; try { S.mine = localStorage.getItem(S_MINE) === '1'; } catch (_) {}
const setMine = v => { S.mine = v; try { localStorage.setItem(S_MINE, v ? '1' : '0'); } catch (_) {} };
// 右上角選單的「只看我負責的」
A.brief = function () {
  if (!A.meId()) { A.toast(window.FB_EMAIL ? '請先到後台成員表填上你的 Google 帳號。' : '請先在右上角選「我是誰」。'); return; }
  setMine(true); A.go('overview');
};

/* ---------- 共用小元件 ---------- */
const card = (head, body) => h('section', { class: 'bz' }, head, body);
const chead = (title, sub, right) => h('div', { class: 'ch' }, h('h2', null, title), sub ? h('small', null, sub) : '', right ? h('div', { class: 'r' }, right) : '');
// 頁面標題：名稱、分頁、這一頁的動作排在同一行
const pageHead = (title, tabs, act) => h('div', { class: 'page-h' }, h('h1', null, title), tabs || '', act ? h('div', { class: 'act' }, act) : '');
const tabBar = (list, cur, pick) => h('div', { class: 'tabs', role: 'group', 'aria-label': '檢視方式' }, list.map(([k, t, n]) => h('button', { type: 'button', 'data-f': 'tab-' + k, 'aria-pressed': String(cur === k), onclick: () => { if (A.blocked(() => { S.drawer = null; pick(k); A.render(); })) return; S.drawer = null; pick(k); S.entering = true; A.render(); } }, t, n ? h('b', null, String(n)) : '')));
const btn = (t, fn, cls) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick: fn }, t);
const tx = (t, fn, cls) => h('button', { class: 'tx' + (cls ? ' ' + cls : ''), type: 'button', onclick: fn }, t);
const segBar = (list, cur, pick, lab) => h('div', { class: 'seg', role: 'group', 'aria-label': lab || null }, list.map(([k, t]) => h('button', { type: 'button', 'data-f': 'seg-' + k, 'aria-pressed': String(cur === k), onclick: () => { pick(k); A.render(); } }, t)));
const stTag = s => h('span', { class: 'tag ' + ({ '完成': 't-good', '進行中': 't-blue', '待確認': 't-warn', '已開會': 't-ink', '紀錄完成': 't-good', '已排定': 't-teal', '摘要完成': 't-teal', '已導讀': 't-good', '閱讀中': 't-blue', '已核定': 't-good', '已提送': 't-blue', '已回應': 't-good', '已辦結': 't-good' }[s] || '') }, s || '未設定');
const emptyBox = (title, sub, b) => h('div', { class: 'empty' }, h('b', null, title), sub, b ? h('div', { style: 'margin-top:12px' }, b) : '');
const editDot = key => A.editorsOf(key).length ? h('span', { class: 'edit-dot', title: '有人正在看這一筆' }) : '';
/* 直接在日期上改：點日期就從那裡打開月曆，選好後期程圖上的標線從舊日期滑到新日期 */
const pickDate = function (at, cur, save, clr) {
  const r = at.getBoundingClientRect(), i = h('input', { type: 'date', class: 'pickd', 'aria-label': '改日期' }); i.value = cur || ''; i.style.left = r.left + 'px'; i.style.top = r.top + 'px'; document.body.append(i);
  let over = false; const end = () => { if (over) return; over = true; setTimeout(() => i.remove(), 0); };
  i.addEventListener('change', async () => { const v = i.value, row = at.closest('[data-k]'), k = row && row.dataset.k, back = () => { if (k) A.fx.mark(k); save(cur || ''); }; end(); if (!v && clr && cur) { save(''); A.toastUndo('日期已清掉', back); return; } if (!v || v === cur) return; if (k) A.fx.mark(k); await A.fx.toDate(cur, v); save(v); if (cur) A.toastUndo('改到 ' + A.mdw(v), back); });
  i.addEventListener('blur', () => setTimeout(end, 150)); i.focus({ preventScroll: true }); try { i.showPicker(); } catch (_) { i.classList.add('on'); }
};
const dueBtn = (v, save, ok, lab) => { const late = !ok && !!v && v < today(), cls = 'is-d' + (late ? ' r' : v ? '' : ' none'), kids = [v ? A.mdw(v) : S.canWrite ? '訂期限' : '', late ? h('small', null, lateTxt(v)) : ''];
  return S.canWrite ? h('button', { class: cls, type: 'button', title: lab || '期限', onclick: e => { e.stopPropagation(); pickDate(e.currentTarget, v, save, true); } }, kids) : h('span', { class: cls }, kids); };
/* 做完一件：打勾、劃掉、小點飛到完成數，存檔後下面的往上遞補；六秒內可以復原 */
const finishRow = async function (e, x) {
  const row = e.currentTarget.closest('[data-k]'); if (!row || row.classList.contains('fx-done')) return;
  await A.fx.finish(row, x.main[3] ? '[data-nk="' + x.main[3] + '"]' : ''); A.fx.gone = x.k; if (await x.main[1]() === false) { A.render(); return; } A.toastUndo(x.main[0] + '：' + x.t, () => { A.fx.mark(x.k); x.main[2](); });
};
const readyGate = frag => { if (!S.ready) { frag.append(emptyBox('資料載入中…', '')); return false; } return true; };

/* 會前步驟：依開會日往前推的工作天，一步一段，做完的填滿；日期一改，整條跟著移 */
function prepLine(m, act) {
  const steps = A.prep(m); if (!steps.length) return '';
  const cell = (s, i) => { const nx = steps[i + 1] ? steps[i + 1].due : m.date, g = s.due && nx ? Math.max(1, Math.min(8, A.diff(nx, s.due))) : 1;
    return h('div', { class: s.st, style: '--g:' + g }, h('i'), h('b', null, s.name), h('small', null, s.due ? A.mdw(s.due) + (s.done ? '' : '，' + gapTxt(s.due)) : '待定日期'),
      act && S.canWrite && (s.st === 'now' || s.st === 'late') ? h('button', { class: 'go', type: 'button', onclick: () => setPrep(m, s.id, true) }, '完成') : act && S.canWrite && s.done ? tx('取消完成', () => setPrep(m, s.id, false), 'q') : ''); };
  return h('div', { class: 'pw' }, steps.map(cell), h('div', { class: 'mt', style: '--g:1' }, h('i'), h('b', null, '開會'), h('small', null, m.date ? A.mdw(m.date) : '未定')));
}
/* 各類會議開了幾場：一格一場，實心是已開、框起來的是排了日期 */
function meetingMatrix() {
  const box = h('div', { class: 'mx' }), ts = types().filter(t => Number(t.quota) > 0); if (!ts.length) return h('p', { class: 'cap' }, '後台還沒設定會議類型與應辦場次。');
  ts.forEach(t => { const ms = S.meetings.filter(m => m.type === t.id), d = ms.filter(held).length, s = ms.filter(m => !held(m) && m.date).length, sq = h('div', { class: 'sq' });
    for (let i = 0; i < Math.max(Number(t.quota), d + s); i++) sq.append(h('i', { class: i < d ? 'd' : i < d + s ? 's' : null }));
    box.append(h('div', { class: 'mr' }, h('span', null, t.name), sq, h('span', { class: 'c' }, h('b', null, d), ' / ' + t.quota))); });
  box.append(h('div', { class: 'leg' }, h('span', null, h('i', { class: 'd' }), '已開'), h('span', null, h('i', { class: 's' }), '排了日期'), h('span', null, h('i'), '還沒排')));
  return box;
}
// 導讀只針對成大議題案的 24 個議題，依「議題數」分：份額整份 1、半份 0.5，題數用最大餘數法
const DONE_ST = ['摘要完成', '已導讀'];
const isCK = i => { const n = Number(i.no); return n >= 1 && n <= 24; };
const ckI = () => S.issues.filter(isCK);
A.ckIssues = ckI;
A.readTargets = function (readers, total) {
  const units = readers.reduce((a, p) => a + Number(p.share), 0), out = {}; if (!units) return out;
  const raw = readers.map(p => { const q = total * Number(p.share) / units; return { id: p.id, n: Math.floor(q), f: q - Math.floor(q) }; });
  let left = total - raw.reduce((a, r) => a + r.n, 0);
  [...raw].sort((x, y) => y.f - x.f).forEach(r => { if (left > 0) { r.n++; left--; } });
  raw.forEach(r => { out[r.id] = r.n; }); return out;
};
A.allocation = function () {
  const readers = S.people.filter(p => Number(p.share) > 0), tg = A.readTargets(readers, ckI().length);
  return readers.map(p => { const iss = ckI().filter(i => i.reader === p.id).sort((a, b) => a.no - b.no); return { p, iss, n: iss.length, done: iss.filter(i => DONE_ST.includes(i.status)).length, target: tg[p.id] || 0 }; });
};
const pagesOf = i => (i.pages && i.pages[1] && i.pages[0]) ? (i.pages[1] - i.pages[0] + 1) : 0;
function readingStrip() {
  const al = A.allocation().filter(x => x.n > 0);
  if (!al.length) return h('p', { class: 'cap' }, '還沒分配導讀人。到「議題」頁按「依議題數自動分配」。');
  const strip = h('div', { class: 'strip' });
  al.forEach(({ p, iss, n, done }) => {
    const bar = h('div', { class: 'bar rd' }), lb = h('div', { class: 'lbls' });
    iss.forEach(i => { bar.append(h('div', { class: 'sg st-' + (i.status || '未開始'), style: 'flex:1', title: '議題 ' + i.no + (i.name ? '　' + i.name : '') + '｜' + (i.status || '未開始') })); lb.append(h('span', { style: 'flex:1' }, i.no)); });
    strip.append(h('div', { class: 'blk', style: 'flex:' + n }, h('div', { class: 'bh' }, h('b', null, p.name), h('small', null, done + ' / ' + n), Number(p.share) < 1 ? h('em', null, '半份') : ''), bar, lb));
  });
  return strip;
}
A.pages = {};
/* ---------- 各頁共用：範圍、下一場會議、完成數 ---------- */
const PK = [0, 1, 2, 3, 1, 4, 3, 2, 5]; // 階段依順序配色：期程圖、階段清單、甘特圖都用同一組
const nextMeet = () => S.meetings.filter(m => m.date && m.date >= today() && !held(m)).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
const nextDeliv = () => A.deliverables().find(d => A.delivStatus(d) === '未提送' && A.delivDue(d));
const shortT = t => String(t || '會議').replace(/^全國國土計畫(通盤檢討)?/, '').replace(/（[^）]*）$/, '').trim() || String(t || '會議');
const I = { meet: '<path d="M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11zM3 20c.4-3.600 2.800-5.600 6-5.600s5.600 2 6 5.600M16 5.200a3 3 0 0 1 0 5.600M17.500 14.800c2 .6 3.200 2.300 3.500 5.200"/>', read: '<path d="M12 6c-2-1.600-5-2-8-1.500V19c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.400 12 6zM12 6v14.500"/>', flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>', pin: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>' };
const isHear = m => /公聽/.test((A.typeOf(m.type) || {}).name || '') || /公聽/.test(m.title || '');
const hearQuota = () => { const t = types().find(x => /公聽/.test(x.name)); return t ? Number(t.quota) || 0 : 0; };
// 地圖上的公聽會：黑色標籤寫縣市和日期，滑過去那個縣市會升起來
const hearMarks = () => S.meetings.filter(m => m.county && isHear(m)).map(m => ({ id: m.id, county: m.county, t: m.county + '公聽會', s: held(m) ? A.md(m.date) + ' 辦過了' : m.date ? A.mdw(m.date) : '還沒排日期', st: held(m) ? 'done' : '', open: () => A.openDrawer('meeting', m.id) }));
/* 全案期程圖：總覽和時程頁共用同一張 */
function planSet() {
  const ph = A.exPhases(), td = today(); if (!ph.length) return null; const b = ph.map(p => p.x2).sort().pop();
  return A.planChart('plan').set({ a: moHead(ph[0].x1), b: A.addDays(moTail(b), 1), ph: ph.map((p, i) => ({ id: p.name, t: p.name, a: p.x1, b: p.x2, st: p.st, k: PK[i % PK.length], n: p.items.filter(t => !t.off).length, open: () => exJump(p.name) })),
    dot: S.meetings.filter(m => m.date).map(m => ({ d: m.date, t: m.title || '會議', st: held(m) ? 'done' : m.date < td ? 'late' : '', open: () => A.openDrawer('meeting', m.id) })),
    flag: A.deliverables().filter(d => A.delivStatus(d) === '未提送' && A.delivDue(d)).map(d => ({ d: A.delivDue(d), t: d.name, open: () => A.go('contract') })) });
}
const planLeg = () => h('span', { class: 'lg' }, h('span', null, h('i', { class: 'sq', style: 'border-radius:50%' }), '會議'), h('span', null, h('i', { class: 'sq', style: 'background:var(--or)' }), '交件期限'));

/* ---------- 總覽 ---------- */
S.tdx = {};
/* 倒數：下一場會議、下一份報告、已過天數。換一個，小點重新排成那個數字，期程圖上的標線也從今天走到那一天 */
let cdDots = null;
function cdBox() {
  const td = today(), nm = nextMeet(), dl = nextDeliv(), dn = A.dayNo(), st = S.project.startDate, ph = A.exPhases(), tabs = [];
  if (nm) tabs.push({ k: 'meet', t: '下一場會議', n: A.diff(nm.date, td), d: nm.date, s: A.roc(nm.date), m: shortT(nm.title), go: () => A.openDrawer('meeting', nm.id) });
  if (dl) { const d = A.delivDue(dl); tabs.push({ k: 'deliv', t: dl.name, n: Math.max(0, A.diff(d, td)), late: d < td ? A.diff(td, d) : 0, d, s: A.roc(d), m: '契約第 ' + (A.deliverables().indexOf(dl) + 1) + ' 期', go: () => A.go('contract') }); }
  if (dn > 0) tabs.push({ k: 'past', t: '已過', n: dn, d: td, from: st, s: '共 ' + A.totalDays() + ' 天', m: A.roc(st) + ' 起算', go: () => A.go('contract') });
  if (!cdDots) cdDots = A.dots({ n: () => Math.min(1200, A.totalDays()), day: () => A.dayNo() || 0 });
  const b1 = h('b'), b2 = h('span'), b3 = h('small'), u = h('button', { type: 'button', class: 'cd-u' }, b1, b2, b3), bar = h('div', { class: 'cd-t', role: 'group', 'aria-label': '倒數' });
  const show = (x, tap) => { S.cdTab = x.k; [...bar.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === x.k))); b1.textContent = x.late ? '天，逾期' : x.n || x.k === 'past' ? '天' : '就是今天'; b2.textContent = x.s; b3.textContent = x.m; u.onclick = x.go; u.title = x.m; cdDots.set(x.late || x.n); if (tap) A.mark(x.d, x.from || td); };
  tabs.forEach(x => bar.append(h('button', { type: 'button', 'data-c': x.k, onclick: () => show(x, true) }, x.t)));
  const box = h('section', { class: 'cd', 'aria-label': '倒數與階段' }, bar, cdDots.el, u, h('ul', null, ph.map(p => { const now = p.st === 'now', hot = on => { const b = document.querySelector('.pc-b[data-ph="' + CSS.escape(p.name) + '"]'); if (b) b.classList.toggle('hot', on); };
    return h('li', { class: p.st || null, style: now ? '--v:' + Math.max(2, Math.min(100, (A.diff(td, p.x1) + 1) / (A.diff(p.x2, p.x1) + 1) * 100)).toFixed(1) + '%' : null }, h('button', { type: 'button', 'data-d': p.x1, title: p.name + '，' + exRange(p), onclick: () => exJump(p.name), onpointerenter: () => hot(true), onpointerleave: () => hot(false) }, h('i'), p.name, h('span', null, A.roc(p.x1).slice(0, 6)))); })));
  const cur = tabs.find(x => x.k === S.cdTab) || tabs[0]; if (cur) show(cur); else { u.remove(); cdDots.set('0'); }
  return box;
}
/* 下一場會議開會前要做完的步驟 */
function seaBox() {
  const m = nextMeet(), ps = m ? A.prep(m) : []; if (!ps.length) return ''; // 沒有設定會前步驟就留白，不重複倒數卡的內容
  return h('div', { class: 'sea' }, h('small', null, '會前作業'), h('button', { type: 'button', 'data-d': m.date, onclick: () => A.openDrawer('meeting', m.id) }, A.mdw(m.date) + shortT(m.title)),
    h('ol', { class: 's4' }, ps.map(p => h('li', { class: p.st, 'data-d': p.due || null }, p.name, h('b', null, p.done ? '完成' : p.due ? A.md(p.due) : ''))), h('li', { 'data-d': m.date }, '開會', h('b', null, A.md(m.date)))));
}
/* 要處理：打勾就完成，點文字在原地展開，點日期改期限 */
const RNG = [['d', '今天'], ['w', '這週'], ['w2', '兩週內'], ['all', '全部']];
const todoRange = () => { const td = today(), mon = monOf(td), r = S.tdR || 'w2', to = d => '到 ' + A.mdw(d);
  if (r[0] === 'k') { const a = r.slice(1), b = A.addDays(a, 6); return { a, b, t: A.md(a) + ' 到 ' + A.md(b) + ' 那一週' }; }
  return r === 'd' ? { b: td, t: '含逾期的' } : r === 'w' ? { b: A.addDays(mon, 6), t: to(A.addDays(mon, 6)) } : r === 'all' ? { b: '9999-12-31', t: '' } : { b: A.addDays(td, 14), t: to(A.addDays(td, 14)) }; };
const showRange = () => { const r = todoRange(); if (r.b > '9') A.span(null); else A.span(r.a || today(), r.b); };
const grade = d => { const n = A.diff(d, today()); return n < 0 ? ['late', '逾期 ' + -n + ' 天'] : n === 0 ? ['now', '今天'] : n === 1 ? ['soon', '明天'] : ['', A.mdw(d)]; };
const todoRow = x => { const g = grade(x.d), m = x.main, tick = m && /^(完成|辦結)$/.test(m[0]), run = e => { e.stopPropagation(); finishRow(e, x); }, isT = x.k.startsWith('task:');
  return h('div', { class: 'tdo' + (g[0] ? ' ' + g[0] : ''), 'data-k': x.k, 'data-d': x.d },
    tick ? h('button', { class: 'chk', type: 'button', title: m[0], 'aria-label': m[0] + '：' + x.t, onclick: run }) : h('span', { class: 'nock' }),
    h('button', { class: 'tdo-t', type: 'button', onclick: x.open }, h('span', { class: 'tt' }, x.t), x.crit ? [' ', h('em', null, '關鍵')] : '', x.s && !isT ? [' ', h('small', null, x.s)] : '', isT ? editDot(x.k) : ''),
    m && !tick ? h('button', { class: 'go', type: 'button', 'aria-label': m[0] + '：' + x.t, onclick: run }, m[0]) : x.who ? h('span', { class: 'tdo-o', title: x.who + '負責' }, x.who) : x.take ? h('button', { class: 'me1', type: 'button', title: '還沒有人負責，按一下由我來', onclick: () => { A.fx.mark(x.k); x.take(); } }, '我來') : h('span'),
    x.move ? h('button', { class: 'due', type: 'button', title: A.mdw(x.d) + '，按一下改日期', onclick: e => { e.stopPropagation(); pickDate(e.currentTarget, x.d, x.move); } }, g[1]) : h('span', { class: 'due', title: A.mdw(x.d) }, g[1])); };
const pendRow = x => { const m = A.byId('meetings', x.k.slice(8)) || {}, y = A.typeOf(m.type);
  return h('div', { class: 'tdo dt late', 'data-k': x.k, 'data-d': x.d }, x.move ? h('button', { class: 'tdo-d', type: 'button', title: '改日期', onclick: e => { e.stopPropagation(); pickDate(e.currentTarget, x.d, x.move); } }, A.mdw(x.d)) : h('span', { class: 'tdo-d' }, A.mdw(x.d)),
    h('button', { class: 'tdo-t', type: 'button', onclick: x.open }, h('span', { class: 'tt' }, x.t), y ? [' ', h('small', null, y.name)] : '', editDot(x.k)), x.main ? h('button', { class: 'go', type: 'button', 'aria-label': x.main[0] + '：' + x.t, onclick: e => { e.stopPropagation(); finishRow(e, x); } }, x.main[0]) : h('span'), h('span', { class: 'due' }, grade(x.d)[1])); };
function todoBox() {
  const me = A.meId(), mine = S.mine && !!me, r = todoRange(), pend = A.meetPending(), skip = new Set(pend.map(m => 'meeting:' + m.id)), all = A.todo(r.b, { mine }).filter(x => !skip.has(x.k) && (!r.a || x.d >= r.a));
  if (!S.tdAll && all.length > 8 && all.slice(7).some(x => A.fx.mine(x.k))) S.tdAll = true; // 剛改日期的那件排到收合的部分時，把清單打開，看得到它移到哪裡
  const show = S.tdAll || all.length <= 8 ? all : all.slice(0, 7);
  const box = h('section', { class: 'bz', id: 'todo' }, h('div', { class: 'tdo-h' }, h('h2', null, '要處理', h('b', { 'data-nk': 'todo' }, String(all.length))), h('small', null, r.t), h('div', { class: 'r' }, tx('LINE 本週提醒', () => A.lineWeekModal()))),
    h('div', { class: 'rng', role: 'group', 'aria-label': '看到什麼時候' }, RNG.map(([k, t]) => h('button', { type: 'button', 'data-f': 'rg-' + k, 'aria-pressed': String((S.tdR || 'w2') === k), onclick: () => { S.tdR = k; S.tdAll = false; A.render(); showRange(); } }, t)), me ? segBar([['all', '全部的人'], ['me', '我的']], mine ? 'me' : 'all', k => setMine(k === 'me')) : ''),
    show.map(todoRow));
  if (!all.length) box.append(h('p', { class: 'nothing' }, mine ? '這段時間沒有你負責的期限。' : '這段時間沒有到期的工作。'));
  if (show.length < all.length || S.tdAll && all.length > 8) box.append(h('button', { class: 'tdo-x', type: 'button', onclick: () => { S.tdAll = !S.tdAll; A.render(); } }, S.tdAll ? '收起來' : '再看 ' + (all.length - show.length) + ' 件'));
  if (pend.length) box.append(h('button', { class: 'tdo-x', type: 'button', onclick: () => { S.mView = 'list'; A.go('meetings'); } }, '有 ' + pend.length + ' 場會議過了日期還沒標記', h('i', null, '去標記')));
  return box;
}
/* 工項：每週累計，綠線是已完成、紫線是照期限應該完成的 */
const doneOn = t => t.doneAt || (t.updatedAt ? A.isoDay(t.updatedAt) : '') || t.due || '';
function workBox() {
  const ours = A.ours(), dn = ours.filter(t => t.status === '完成'), td = today(), mon = monOf(td), ds = ours.map(t => t.due).filter(Boolean).sort(), w0 = [monOf(ds[0] || td), A.addDays(mon, -84)].sort()[1], wk = [];
  for (let w = w0, z = A.addDays(mon, 35); w <= z; w = A.addDays(w, 7)) { const e = A.addDays(w, 6); wk.push({ w, plan: ours.filter(t => t.due && t.due <= e).length, done: w <= td ? dn.filter(t => doneOn(t) <= e).length : null }); }
  const go = () => { setSched('list'); A.go('schedule'); }, L = 300, H = 96, mx = Math.max(1, ours.length), X = i => i / Math.max(1, wk.length - 1) * L, Y = v => H - v / mx * H, path = (l, f) => l.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(f(x)).toFixed(1)).join(''), dl = wk.filter(x => x.done != null), li = dl.length - 1;
  if (li >= 0) dl[li].done = dn.length; const s = A.s('svg', { viewBox: '0 0 ' + L + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': '工項完成 ' + dn.length + '，到今天應完成 ' + (dl[li] || {}).plan }), P = (d, c, a) => { const e = A.s('path', Object.assign({ d }, a || {})); if (c) e.setAttribute('class', c); s.append(e); return e; };
  s.innerHTML = '<defs><linearGradient id="wg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#77c21b" stop-opacity=".32"/><stop offset="1" stop-color="#77c21b" stop-opacity="0"/></linearGradient></defs>'; P('M0 ' + H + 'H' + L, '', { style: 'stroke:var(--hair-2)', 'vector-effect': 'non-scaling-stroke' });
  if (li >= 0) P(path(dl, x => x.done) + 'L' + X(li).toFixed(1) + ' ' + H + 'L0 ' + H + 'Z', '', { fill: 'url(#wg)' }); const a = P(path(wk, x => x.plan), 'p a'), b = li >= 0 ? P(path(dl, x => x.done), 'p b') : null;
  if (A.fx.fresh('work')) [a, b].forEach((e, i) => { if (!e) return; e.setAttribute('pathLength', 1); e.style.strokeDasharray = 1; const an = A.fx.anim(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1200, delay: 150 + i * 150, fill: 'backwards' }); if (an) an.onfinish = () => { e.style.strokeDasharray = ''; }; });
  let pm = ''; const ax = h('div', { class: 'xl' }, wk.map((x, i) => { const m = x.w.slice(0, 7); if (m === pm) return ''; const f = !pm; pm = m; return (f && Number(x.w.slice(8)) > 14) || i > wk.length - 3 ? '' : h('span', { style: 'left:' + i / Math.max(1, wk.length - 1) * 100 + '%' }, Number(m.slice(5)) + ' 月'); }));
  return h('section', { class: 'bz' }, chead('工項', '', h('span', { class: 'lg' }, h('span', null, h('i'), '已完成'), h('span', null, h('i', { class: 'v' }), '應完成'))), h('div', { class: 'bn' }, h('span', { 'data-nk': 'task' }, String(dn.length)), h('small', null, '/ ' + ours.length)),
    h('div', { class: 'lc', title: '到今天完成 ' + dn.length + ' 項，照期限應完成 ' + ((dl[li] || {}).plan || 0) + ' 項', onclick: go, style: 'cursor:pointer' }, s, li >= 0 ? h('i', { 'data-k': 'pt:work', style: 'left:' + X(li) / L * 100 + '%;top:' + Y(dl[li].done) / H * 100 + '%' }) : ''), ax);
}
/* 每週到期：一根一週，綠的是做完的。點一根，左邊只看那一週 */
function weekBox() {
  const td = today(), mon = monOf(td), ours = A.ours().filter(t => t.due), wk = []; for (let i = -9; i <= 8; i++) { const w = A.addDays(mon, i * 7), e = A.addDays(w, 6), l = ours.filter(t => t.due >= w && t.due <= e), d = l.filter(t => t.status === '完成').length; wk.push({ w, i, d, o: l.length - d }); }
  const mx = Math.max(1, ...wk.map(x => x.d + x.o)), n = wk.filter(x => x.i === 0 || x.i === 1).reduce((a, x) => a + x.o, 0), grow = A.fx.fresh('week'), sel = (S.tdR || '').slice(1); let pm = '';
  const bars = h('div', { class: 'wkb' }, wk.map((x, i) => { const b = h('button', { type: 'button', class: (x.i === 0 ? 'td' : x.i < 0 && x.o ? 'late' : '') + (x.d + x.o ? '' : ' z') + (sel === x.w ? ' sel' : ''), title: A.md(x.w) + ' 那一週：' + (x.d + x.o ? (x.o ? '還有 ' + x.o + ' 件' : '') + (x.o && x.d ? '，' : '') + (x.d ? '完成 ' + x.d + ' 件' : '') : '沒有到期的'), 'data-d': x.w, onclick: () => { S.tdR = sel === x.w ? 'w2' : 'k' + x.w; S.tdAll = false; A.render(); showRange(); } }, x.o ? h('i', { style: 'height:' + x.o / mx * 100 + '%' }) : '', x.d || !x.o ? h('u', { style: 'height:' + x.d / mx * 100 + '%' }) : '');
    if (grow) [...b.children].forEach(c => A.fx.anim(c, [{ transform: 'translateY(100%) scaleY(0)' }, { transform: 'none' }], { duration: 420, delay: 100 + i * 28, fill: 'backwards' })); return b; }));
  return h('section', { class: 'bz' }, chead('每週到期', '', h('span', { class: 'lg' }, h('span', null, h('i', { class: 'sq' }), '完成'), h('span', null, h('i', { class: 'sq o' }), '還沒'), h('span', null, h('i', { class: 'sq', style: 'background:var(--ink)' }), '這週'))), h('div', { class: 'bn' }, h('span', { 'data-nk': 'wk2' }, String(n)), h('small', null, '件，這週和下週')), bars,
    h('div', { class: 'xl' }, wk.map((x, i) => { const m = x.w.slice(0, 7); if (m === pm) return ''; const f = !pm; pm = m; return (f && Number(x.w.slice(8)) > 14) || i > wk.length - 3 ? '' : h('span', { style: 'left:' + i / wk.length * 100 + '%' }, Number(m.slice(5)) + ' 月'); })));
}
/* 五個關鍵數字，點進去就是那一頁 */
function knBox() {
  const rd = ckI(), dl = A.deliverables(), hs = S.meetings.filter(isHear), dec = allDecisions().filter(x => !x.d.done).length;
  return h('section', { class: 'bz kn' }, [['meet', '會議', 'meet', A.heldCount(), A.quotaTotal(), () => { S.mView = 'list'; A.go('meetings'); }], ['read', '導讀', 'read', rd.filter(i => DONE_ST.includes(i.status)).length, rd.length, () => A.go('issues')], ['flag', '報告', 'deliv', dl.filter(d => A.delivStatus(d) !== '未提送').length, dl.length, () => A.go('contract')],
    ['pin', '公聽會', 'hear', hs.filter(held).length, hearQuota() || hs.length, () => { S.mView = 'list'; A.go('meetings'); }], ['ok', '決議未辦結', 'dec', dec, null, () => { S.mView = 'dec'; A.go('meetings'); }]]
    .map(([i, t, k, n, all, go]) => h('button', { type: 'button', onclick: go }, h('span', null, ic(I[i]), t), h('b', null, h('span', { style: 'display:inline;font-size:inherit;color:inherit', 'data-nk': k }, String(n)), all == null ? '' : h('i', null, ' / ' + all)))));
}
/* 還缺資料的：平常收成一行，點開直接在這裡補 */
function gapsBox() {
  const w = S.canWrite, out = h('section', { class: 'bz gap' }, h('div', { class: 'tdo-h' }, h('h2', null, '還缺資料')));
  const dec = allDecisions().filter(x => !x.d.done && (!x.d.owner || !x.d.due)), min = S.meetings.filter(m => m.status === '已開會' && !((m.minutes || {}).latest || (m.minutes || {}).summary || ((m.minutes || {}).decisions || []).length)).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1)), nod = A.ours().filter(t => t.status !== '完成' && !t.due), rev = S.reviews.filter(r => r.status !== '已回應');
  const cap = 6, sec = (k, t, list, row, rest, go) => { if (!list.length) return; const on = !!S.tdx[k];
    out.append(h('button', { class: 'tdo-x', type: 'button', 'data-f': 'gap-' + k, 'aria-expanded': String(on), onclick: () => { S.tdx[k] = !on; A.render(); if (!on) A.fx.unfold(document.querySelector('[data-gap="' + k + '"]')); } }, t, h('b', null, String(list.length)), h('i', null, on ? '收起' : '補上')));
    if (on) out.append(h('div', { class: 'tdo-xb', 'data-gap': k }, list.slice(0, cap).map(row), list.length > cap ? h('button', { class: 'tdo-x', type: 'button', onclick: go }, '還有 ' + (list.length - cap) + ' 筆', h('i', null, rest)) : '')); };
  sec('dec', '決議沒有負責人或期限', dec, ({ m, d, i }) => h('div', { class: 'tdo', 'data-k': 'dec:' + m.id + ':' + i }, h('span', { class: 'tdo-d' }, A.md(m.date)), h('button', { class: 'tdo-t', type: 'button', onclick: () => A.openDrawer('meeting', m.id) }, h('span', { class: 'tt' }, d.text)),
    A.sel(d.owner || '', A.peopleOpts('未指派'), v => patchDec(m, i, { owner: v }), { sm: true, id: 'gdo-' + m.id + i }), dueBtn(d.due, v => patchDec(m, i, { due: v }))), '到決議列管補', () => { S.mView = 'dec'; A.go('meetings'); });
  sec('min', '開完還沒有紀錄的會議', min, m => h('div', { class: 'tdo', 'data-k': 'meeting:' + m.id }, h('span', { class: 'tdo-d' }, A.md(m.date)), h('button', { class: 'tdo-t', type: 'button', onclick: () => A.openDrawer('meeting', m.id) }, h('span', { class: 'tt' }, m.title || '會議')), h('span'), tx('打開補紀錄', () => A.openDrawer('meeting', m.id))), '到會議頁補', () => { S.mView = 'list'; A.go('meetings'); });
  sec('nod', '工項沒有期限', nod, t => h('div', { class: 'tdo', 'data-k': 'task:' + t.id }, h('span', { class: 'tdo-d' }, '未定'), h('button', { class: 'tdo-t', type: 'button', onclick: () => A.openDrawer('task', t.id) }, h('span', { class: 'tt' }, t.title || '未命名')), h('span', { class: 'tdo-o' }, (t.owners || []).map(A.pname).join('、')), w ? tx('訂期限', e => pickDate(e.currentTarget, '', nd => A.patch('tasks', t.id, { due: nd }))) : ''), '到工項清單補', () => { S.schedView = 'list'; A.go('schedule'); });
  if (rev.length) out.append(h('button', { class: 'tdo-x', type: 'button', onclick: () => { S.docTab = 'reviews'; A.go('docs'); } }, '審查意見還沒回應', h('b', null, String(rev.length)), h('i', null, '去回應')));
  return out.children.length > 1 ? out : '';
}
/* 接下來：會議、全案期程、交件期限、放假，照日期排 */
function nextBox() {
  const td = today(), ev = [], add = (d, e) => ev.push(Object.assign({ d }, e)), far = d => (d === td ? '今天' : A.diff(d, td) + ' 天後');
  const run = S.tasks.filter(t => A.isExt(t) && !t.off && exState(t, td) === 'now').sort(exSort);
  S.meetings.forEach(m => { if (m.date >= td && !held(m)) { const rs = A.meetRisks(m); add(m.date, { c: 'm', t: m.title || '會議', s: far(m.date), r: rs.length ? rs[0].txt : '', dl: true, open: () => A.openDrawer('meeting', m.id) }); } });
  S.tasks.forEach(t => { if (A.isExt(t) && t.status !== '完成' && exA(t) > td) add(exA(t), { c: t.off ? '' : 'p', t: exName(t), s: exB(t) > exA(t) ? '到 ' + A.md(exB(t)) : far(exA(t)), off: t.off, open: () => A.openDrawer('task', t.id) }); });
  ((S.calendar && S.calendar.holidays) || []).forEach(x => { if (x.date >= td && x.date <= A.addDays(td, 45)) add(x.date, { t: x.name || '放假', off: true }); });
  const dl = nextDeliv(), dd = dl && A.delivDue(dl) >= td ? A.delivDue(dl) : '';
  ev.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); const list = ev.slice(0, 8), H = A.holidaySet(), by = new Map(); list.forEach(e => { if (!by.has(e.d)) by.set(e.d, []); by.get(e.d).push(e); });
  const one = e => e.open ? h('button', { class: 'nx-e' + (e.c ? ' ' + e.c : '') + (e.dl ? ' dl' : ''), type: 'button', onclick: e.open }, h('span', { class: 'tt' }, e.t), e.s ? [' ', h('small', null, e.s)] : '', e.r ? h('small', { class: 'r' }, e.r) : '') : h('span', { class: 'nx-e' }, e.t);
  const row = (d, cls, kids) => h('div', { class: 'nx-r' + (cls ? ' ' + cls : ''), 'data-d': /^\d/.test(d) ? d : null }, h('span', { class: 'nx-d' }, /^\d/.test(d) ? A.mdw(d) : d), h('div', null, kids));
  const box = h('section', { class: 'bz nx' }, chead('接下來', '', h('span', { class: 'lg' }, [['會議', 'gr'], [A.EXT_CAT, 'vi']].map(([t, c]) => h('span', null, h('i', { class: 'sq', style: 'border-radius:50%;background:var(--' + c + ')' }), t)))));
  if (run.length) box.append(row('進行中', 'td', run.map(t => one({ c: 'p', t: exName(t), s: '到 ' + A.md(exB(t)), open: () => A.openDrawer('task', t.id) }))));
  by.forEach((es, d) => box.append(row(d, H[d] || es.every(e => e.off) ? 'off' : '', es.map(one))));
  if (dd) box.append(row(dd, '', one({ c: 'f', t: '提送' + dl.name, s: A.roc(dd).slice(0, 3) + ' 年，' + far(dd), dl: true, open: () => A.go('contract') })));
  return box;
}
function recentBox() {
  const ms = S.meetings.filter(m => m.date && held(m) && m.minutes && (m.minutes.latest || m.minutes.summary || (m.minutes.decisions || []).length)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 4); if (!ms.length) return '';
  return h('section', { class: 'bz nx' }, chead('最近的會議紀錄', '', tx('決議列管', () => { S.mView = 'dec'; A.go('meetings'); })),
    ms.map(m => { const ds = (m.minutes.decisions || []).filter(d => d.text), o = ds.filter(d => !d.done).length; return h('div', { class: 'nx-r', 'data-d': m.date }, h('span', { class: 'nx-d' }, A.mdw(m.date)), h('div', null, h('button', { class: 'nx-e m', type: 'button', onclick: () => A.openDrawer('meeting', m.id) }, h('span', { class: 'tt' }, m.title || '會議'), ' ', h('small', null, ds.length ? '決議 ' + ds.length + (o ? '，' + o + ' 條還沒辦結' : '，都辦結了') : '有紀錄')))); }));
}
/* 記住左右兩張平常的高度；中間展開一件或列出全部時照這個高度，不跟著拉開 */
const keepH = hg => { const set = () => { if (S.hgH) { hg.style.setProperty('--cdh', S.hgH[0] + 'px'); hg.style.setProperty('--nrh', S.hgH[1] + 'px'); } }; set();
  new ResizeObserver(() => { if (!hg.isConnected || S.tdAll || hg.querySelector('#todo .xp')) return; S.hgH = [hg.children[0].offsetHeight, hg.children[2].offsetHeight]; set(); }).observe(hg); return hg; };
A.pages.overview = function (frag) {
  if (!readyGate(frag)) return; const td = today(), st = S.project.startDate, dn = A.dayNo(), pc = planSet(), todo = todoBox(), stage = h('div', { class: 'stage' }, seaBox());
  if (A.relief) A.relief.mount(stage, { view: 'lie', pad: [20, 4, 30, 4], avoid: '.hg>.cd', marks: hearMarks() });
  frag.append(h('div', { class: 'page-h' }, h('h1', null, '全國國土計畫通盤檢討'), h('p', { class: 'sub' }, Number(td.slice(5, 7)) + ' 月 ' + Number(td.slice(8)) + ' 日 星期' + A.wd(td) + (dn > 0 ? '，履約第 ' + dn + ' 天，共 ' + A.totalDays() + ' 天' : ''))),
    st ? '' : h('div', { class: 'demo-ribbon' }, '還沒填履約起算日，交件期限算不出來。', S.isAdmin ? tx('到後台填', () => A.go('admin')) : ''),
    h('div', { class: 'home' }, stage, keepH(h('div', { class: 'hg' + (S.tdAll ? ' long' : '') }, cdBox(), todo, h('div', { class: 'nr' }, workBox(), weekBox()), h('div', { class: 'full' }, knBox()),
      h('section', { class: 'bz full' }, chead('全案期程', '', [planLeg(), tx('看每一項', () => { setSched('plan'); A.go('schedule'); })]), pc ? pc.el : h('p', { class: 'nothing' }, '還沒有全案期程。')),
      h('div', { class: 'full hg2' }, nextBox(), h('div', null, gapsBox(), recentBox()))))), A.relief ? h('p', { class: 'src' }, A.relief.src) : '');
  showRange();
};

/* ---------- 時程 ---------- */
const SVIEWS = [['plan', '全案期程'], ['list', '工項清單'], ['gantt', '甘特圖']];
S.schedView = 'plan'; S.tlBy = 'date';
try { const v = localStorage.getItem('gt-sv2'); if (v === 'board') { S.schedView = 'list'; S.tlBy = 'st'; } else if (SVIEWS.some(x => x[0] === v)) S.schedView = v; if (localStorage.getItem('gt-tlby') === 'st') S.tlBy = 'st'; } catch (_) {}
S.f = { owner: '', cat: '', status: 'open', q: '' };
const setSched = v => { S.schedView = v; try { localStorage.setItem('gt-sv2', v); } catch (_) {} };
const fHit = t => { const f = S.f; return (!f.owner || (t.owners || []).includes(f.owner)) && (!f.cat || (t.cat || '其他') === f.cat) && (!f.q || (t.title || '').includes(f.q) || (t.note || '').includes(f.q)); };
function filteredTasks() {
  const f = S.f; return A.ours().filter(t => fHit(t) && (f.status === 'all' || (f.status === 'open' ? t.status !== '完成' : t.status === f.status)));
}
A.pages.schedule = function (frag) {
  const v = S.schedView, plan = v === 'plan'; A.onXp = null; A.span(null);
  frag.append(pageHead('時程', tabBar(SVIEWS, v, setSched), [btn('匯出 Excel', exportTasks), S.canWrite ? btn(plan ? '新增期程' : '新增工項', () => plan ? newPlanItem() : A.newTask()) : '']));
  if (!readyGate(frag)) return;
  if (plan) { frag.append(planView()); return; }
  const f = S.f, ours = A.ours(), dn = ours.filter(t => t.status === '完成').length;
  const q = h('input', { class: 'in sm', type: 'search', placeholder: '找工項', value: f.q, id: 'task-q', style: 'width:150px' }); q.addEventListener('change', () => { f.q = q.value.trim(); A.render(); });
  const tb = h('div', { class: 'toolbar' }, v === 'list' ? segBar([['date', '依時間'], ['st', '依狀態']], S.tlBy, k => { S.tlBy = k; try { localStorage.setItem('gt-tlby', k); } catch (_) {} }, '排列方式') : '',
    A.sel(f.owner, A.peopleOpts('全部負責人'), x => { f.owner = x; A.render(); }, { sm: true, id: 'f-owner' }), A.sel(f.cat, [['', '全部分類'], ...CATS.map(c => [c, c])], x => { f.cat = x; A.render(); }, { sm: true, id: 'f-cat' }),
    v === 'list' && S.tlBy === 'st' ? '' : A.sel(f.status, [['open', '未完成'], ['all', '全部狀態'], ...STATUS.map(x => [x, x])], x => { f.status = x; A.render(); }, { sm: true, id: 'f-status' }), q,
    f.owner || f.cat || f.q ? tx('清除條件', () => { f.owner = f.cat = f.q = ''; A.render(); }) : '', h('span', { class: 'sp' }), h('span', { class: 'pg' }, '完成', h('b', { 'data-nk': 'task' }, String(dn)), h('i', null, ' / ' + ours.length)));
  tb.querySelectorAll('select').forEach(x => { x.disabled = false; });
  frag.append(tb, !ours.length ? emptyBox('還沒有工項', '按「新增工項」開始；會議決議也可以一鍵轉成工項。', S.canWrite ? btn('新增工項', () => A.newTask()) : null) : v === 'gantt' ? ganttView(filteredTasks()) : listView());
};
// 點開的那一筆不在畫面上時，先換到它所在的頁面和檢視
A.reveal = {
  task: id => { const t = A.byId('tasks', id); if (t && A.isExt(t)) { setSched('plan'); const p = A.exPhases().find(x => x.items.some(y => y.id === id)); if (p) S.exFold[p.name] = false; } else { setSched('list'); Object.assign(S.f, { owner: '', cat: '', q: '', status: t && t.status === '完成' ? 'all' : 'open' }); } return 'schedule'; },
  meeting: () => { S.mView = 'list'; S.mType = ''; return 'meetings'; },
  issue: id => { const i = A.byId('issues', id); S.issView = i && !isCK(i) ? 'agency' : 'list'; return 'issues'; },
  letter: () => { S.docTab = 'letters'; return 'docs'; }, review: () => { S.docTab = 'reviews'; return 'docs'; }, contact: () => { S.docTab = 'contacts'; return 'docs'; }, event: () => { S.docTab = 'events'; return 'docs'; },
  duty: () => 'contract', planrow: id => A.planReveal(id)
};

/* 全案期程：和工項放同一個集合，用 A.isExt 分辨。另有 phase 階段、seq 同週先後、off 假期、ver 哪一版。
   原表只寫到「第幾週」，所以週次一律由日期反推：該月第 N 個週一起的那一週 */
const monOf = d => A.addDays(d, -((A.parse(d).getDay() + 6) % 7));
const moHead = d => d.slice(0, 8) + '01', moTail = d => A.addDays(moHead(A.addDays(moHead(d), 32)), -1);
const rocYM = d => (Number(d.slice(0, 4)) - 1911) + '/' + Number(d.slice(5, 7));
const exA = t => t.start || t.due || '', exB = t => { const a = exA(t), b = t.due || a; return b < a ? a : b; };
const exName = t => String(t.title || '未命名').replace(/^署方[：:]\s*/, '');
const exWhole = t => exA(t) === moHead(exA(t)) && exB(t) === moTail(exB(t));
// 結束算在哪個月：看最後一週的週一，例如 2/28–3/3 那一週算 2 月
const exEndM = t => { const a = exA(t), b = exB(t), m = monOf(b); return exWhole(t) ? b : m < a ? a : m; };
const wkNo = d => { const m = monOf(d); return m.slice(0, 7) === d.slice(0, 7) ? Math.ceil(Number(m.slice(8)) / 7) : 0; };
const exWeek = t => {
  const a = exA(t), b = exB(t); if (!a) return ''; if (exWhole(t)) return a.slice(0, 7) === b.slice(0, 7) ? '整月' : '';
  const n = wkNo(a), e = monOf(b); if (!n) return ''; if (e <= monOf(a)) return '第 ' + n + ' 週';
  return e.slice(0, 7) === a.slice(0, 7) ? '第 ' + n + '–' + wkNo(e) + ' 週' : '第 ' + n + ' 週起';
};
const exDate = t => { const a = exA(t), b = exB(t); return !a ? '未定' : a === b ? A.mdw(a) + (t.startTime || t.dueTime ? ' ' + (t.startTime || t.dueTime) : '') : A.md(a) + '–' + A.md(b); };
A.exWhen = t => [exA(t) ? rocYM(exA(t)) : '', exWeek(t), exDate(t)].filter(Boolean).join('　');
const exState = (t, td) => t.status === '完成' ? 'done' : !exA(t) ? '' : exB(t) < td ? 'past' : exA(t) <= td ? 'now' : '';
const exSort = (p, q) => { const a = exA(p), b = exA(q); return a < b ? -1 : a > b ? 1 : (p.seq || 0) - (q.seq || 0); };
A.exPhases = function () {
  const td = today(), by = new Map();
  S.tasks.filter(t => A.isExt(t) && exA(t)).sort(exSort).forEach(t => { const k = t.phase || '未分階段'; if (!by.has(k)) by.set(k, []); by.get(k).push(t); });
  const out = [...by].map(([name, items]) => { const a = exA(items[0]), b = items.map(exB).sort().pop(), em = items.map(exEndM).sort().pop();
    return { name, items, a, b, em, st: b < td || items.every(t => t.status === '完成') ? 'past' : a <= td ? 'now' : '' }; });
  // 階段尺以整個月為單位；兩個階段落在同一個月時才用實際日期，避免疊在一起
  const n1 = out.find(p => !p.st); if (n1) n1.nx = true; // 接下來的那個階段
  out.forEach((p, i) => { const pv = out[i - 1], nx = out[i + 1];
    p.x1 = pv && moTail(pv.em) >= moHead(p.a) ? p.a : moHead(p.a); p.x2 = nx && moHead(nx.a) <= moTail(p.em) ? p.b : moTail(p.em);
    if (pv && p.x1 <= pv.x2) p.x1 = A.addDays(pv.x2, 1); if (p.x2 < p.x1) p.x2 = p.x1; });
  return out;
};
const exRange = p => rocYM(p.a) + (rocYM(p.a) === rocYM(p.em) ? '' : ' – ' + rocYM(p.em));
// 中文斷詞：窄格子換行時不要把詞拆開
const exSeg = (() => { try { return new Intl.Segmenter('zh-Hant', { granularity: 'word' }); } catch (_) { return null; } })();
const exWrap = s => exSeg ? [...exSeg.segment(s)].flatMap((x, i) => i ? [document.createElement('wbr'), x.segment] : [x.segment]) : s;
S.exFold = {};
const exOpen = p => S.exFold[p.name] != null ? !S.exFold[p.name] : p.st === 'now' || !!p.nx || !p.a; // 預設打開現在和下一個階段，其他點一下再展開
function exJump(name) {
  S.exFold[name] = false; setSched('plan'); if (S.page !== 'schedule') A.go('schedule'); else A.render();
  const el = [...document.querySelectorAll('.ex-p')].find(x => x.dataset.p === name); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - A.topGap() - 6, behavior: A.fx.on() ? 'smooth' : 'auto' });
}
A.exJump = exJump;
const nowLine = () => h('div', { class: 'nowl', 'data-k': 'nowl' }, h('span', null, '今天 ' + A.mdw(today())));
/* 一個階段自己的時間軸：跨月標月份，一個月以內標每週一 */
const exAxis = p => { const a = p.x1, n = A.diff(p.x2, a) + 1, X = d => Math.max(0, Math.min(100, A.diff(d, a) / n * 100)), tk = [];
  if (moHead(a) === moHead(p.x2)) for (let d = monOf(A.addDays(a, 6)); d <= p.x2; d = A.addDays(d, 7)) tk.push([X(d), A.md(d)]);
  else for (let d = a; d <= p.x2; d = A.addDays(moTail(d), 1)) tk.push([X(d), Number(d.slice(5, 7)) + ' 月']);
  const k = Math.ceil(tk.length / 7); if (k > 1) tk.forEach((t, i) => { if (i % k) t[1] = ''; }); // 月份多時隔幾個標一次，格線照畫
  return { X, tk }; };
function planView() {
  const ph = A.exPhases(), td = today(), und = S.tasks.filter(t => A.isExt(t) && !exA(t));
  if (!ph.length && !und.length) return emptyBox('還沒有全案期程', '把國土署排定的時程加進來，這裡會依階段排好。', S.canWrite ? btn('新增期程', newPlanItem) : null);
  const work = ph.flatMap(p => p.items).filter(t => !t.off && t.status !== '完成').sort(exSort);
  const now = work.filter(t => exState(t, td) === 'now'), later = work.filter(t => exA(t) > td), next = later.filter(t => exA(t) === exA(later[0]));
  const brief = (k, list, f) => list.length ? h('div', { class: 'ex-q' + (k === '現在' ? '' : ' n') }, h('span', { class: 'ex-k' }, k), h('div', null, list.map((t, i) => h('button', { type: 'button', onclick: () => A.openDrawer('task', t.id) }, h('span', { class: 'tt' }, exName(t)), ' ', h('small', null, f(t, i)))))) : '';
  const vers = [...new Set(S.tasks.filter(A.isExt).map(t => t.ver).filter(Boolean))].sort(), nav = ph.length > 1, pc = planSet();
  const box = h('div', { class: 'ex' }, h('section', { class: 'bz' }, now.length || next.length ? h('div', { class: 'ex-top' }, brief('現在', now, t => '到 ' + A.md(exB(t))), brief('接下來', next, (t, i) => exDate(t) + (i ? '' : '，' + A.diff(exA(t), td) + ' 天後開始'))) : '', pc ? pc.el : '',
    h('div', { class: 'ex-b' }, planLeg(), vers.length ? h('p', { class: 'ex-c' }, '依 ' + vers[vers.length - 1] + ' 版時程。原表寫到第幾週，日期依該月第幾個週一換算' + (S.canWrite ? '；日期確定後，點那一列就能改。' : '。')) : '')));
  const row = (t, m, ax, c) => { const nm = exName(t), k = nm.indexOf('：'), st = exState(t, td), l = ax ? ax.X(exA(t)) : 0;
    return h('button', { type: 'button', class: 'ex-r' + (st ? ' ' + st : '') + (t.off ? ' off' : ''), 'data-k': 'task:' + t.id, 'data-d': exA(t) || null, 'data-e': exB(t) || null, 'aria-label': A.exWhen(t) + '　' + nm + (t.crit ? '　關鍵' : ''), title: t.note || null, onclick: () => A.openDrawer('task', t.id) },
      h('span', { class: 'ex-mo' }, m), h('span', { class: 'ex-w' }, exWeek(t)), h('span', { class: 'ex-d' }, exDate(t)),
      h('span', { class: 'ex-n' }, h('b', null, k > 0 ? nm.slice(0, k) : nm), k > 0 ? h('span', null, nm.slice(k + 1)) : '', t.crit ? [' ', h('em', null, '關鍵')] : '', st === 'done' ? h('i', { class: 'ex-ok' }, '完成') : '', editDot('task:' + t.id)),
      ax ? h('span', { class: 'ex-t', 'aria-hidden': 'true' }, h('i', { class: t.off ? 'off' : 'k' + c, style: 'left:' + l.toFixed(2) + '%;width:' + Math.max(1, ax.X(A.addDays(exB(t), 1)) - l).toFixed(2) + '%' })) : ''); };
  const all = ph.concat(und.length ? [{ name: '未排日期', items: und, a: '', st: '' }] : []);
  if (nav) { const on = all.every(exOpen); box.firstChild.lastChild.append(tx(on ? '全部收起' : '全部展開', () => { all.forEach(p => { S.exFold[p.name] = on; }); A.render(); })); }
  all.forEach((p, pi) => {
    const open = exOpen(p), cnt = p.items.filter(t => !t.off).length, c = PK[pi % PK.length], ax = open && p.a ? exAxis(p) : null; let last = '';
    const rows = open ? h('div', { class: 'ex-l' + (ax ? '' : ' na') }, ax ? h('div', { class: 'ex-gl', 'aria-hidden': 'true' }, ax.tk.map(([x, s]) => h('i', { style: 'left:' + x.toFixed(2) + '%' }, h('b', null, s)))) : '',
      p.items.map(t => { const m = exA(t) ? rocYM(exA(t)) : '', e = row(t, m !== last ? m : '', ax, c); last = m; return e; }), ax && td >= p.x1 && td <= p.x2 ? h('div', { class: 'ex-gl td', 'aria-hidden': 'true' }, h('i', { style: 'left:' + ax.X(td).toFixed(2) + '%' })) : '') : '';
    if (ax && A.fx.fresh('ex-' + p.name)) rows.querySelectorAll('.ex-t i').forEach((e, i) => A.fx.anim(e, [{ clipPath: 'inset(0 100% 0 0 round 5px)' }, { clipPath: 'inset(0 0 0 0 round 5px)' }], { duration: 420, delay: 120 + Math.min(i, 12) * 40, fill: 'backwards' }));
    box.append(h('section', { class: 'ex-p' + (p.st ? ' ' + p.st : ''), 'data-p': p.name },
      h('button', { type: 'button', class: 'ex-h', 'data-f': 'ph-' + p.name, 'data-d': open ? null : p.a || null, 'data-e': open ? null : p.b || null, 'aria-expanded': String(open), onclick: () => { S.exFold[p.name] = open; A.render(); if (!open) A.fx.unfold(document.querySelector('.ex-p[data-p="' + CSS.escape(p.name) + '"] .ex-l')); } }, h('i', { class: 'k' + (p.a ? c : 0) }), h('b', null, p.name), h('span', null, p.a ? exRange(p) : ''), h('small', null, cnt + ' 項' + (p.st === 'now' ? '，現在在這裡' : p.st !== 'past' ? '' : p.items.every(t => t.status === '完成') ? '，都完成了' : '，已過')), h('em')),
      rows));
  });
  return box;
}
async function newPlanItem() {
  const ph = A.exPhases(), p = ph.find(x => x.st === 'now') || ph.find(x => !x.st), id = A.newId();
  if (await A.put('tasks', id, { title: '新的期程', cat: A.EXT_CAT, ext: true, phase: p ? p.name : '', status: '未開始', owners: [], start: '', due: '', note: '', crit: false, createdAt: new Date().toISOString() })) A.openDrawer('task', id);
}

/* 工項清單：依時間（逾期、這週、下週，再往後看各月）或依狀態排 */
function listView() {
  const by = {}, st = S.tlBy === 'st', td = today(), mon = monOf(td), d1 = A.addDays(mon, 6), d2 = A.addDays(mon, 13), ts = st ? A.ours().filter(fHit) : filteredTasks();
  ts.forEach(t => { const d = t.due || '', k = st ? String(STATUS.indexOf(t.status || '未開始')) : t.status === '完成' ? 'z' : !d ? 'y' : d < td ? 'a' : d <= d1 ? 'b' : d <= d2 ? 'c' : 'd' + d.slice(0, 7); (by[k] = by[k] || []).push(t); });
  const keys = Object.keys(by).sort(); if (!keys.length) return emptyBox('沒有符合條件的工項', '調整上面的條件看看。');
  const cap = k => { if (st) return [STATUS[k] || '未開始', '']; if (k === 'a') return ['逾期', '']; if (k === 'b') return ['這週', A.md(mon) + '–' + A.md(d1)]; if (k === 'c') return ['下週', A.md(A.addDays(mon, 7)) + '–' + A.md(d2)]; if (k === 'y') return ['沒有期限', '']; if (k === 'z') return ['完成', ''];
    const m = k.slice(1) + '-01', from = A.addDays(d2, 1); return [(Number(m.slice(0, 4)) - 1911) + ' 年 ' + Number(m.slice(5, 7)) + ' 月', from > m ? A.md(from) + '–' + A.md(moTail(m)) : '']; };
  const row = t => { const s0 = t.status || '未開始', done = s0 === '完成', g = done || !t.due ? null : grade(t.due), rk = done ? [] : A.depRisk(t), k = 'task:' + t.id, me = A.meId(), os = (t.owners || []).map(A.pname).filter(Boolean).join('、'), open = () => A.openDrawer('task', t.id), stop = e => e.stopPropagation();
    const dep = (t.deps || []).map(d => (A.byId('tasks', d) || {}).title).filter(Boolean), save = nd => A.patch('tasks', t.id, Object.assign({ due: nd }, t.start && t.start > nd ? { start: nd } : {}));
    const dt = [t.start && (t.start !== t.due || t.startTime) ? h('span', null, A.mdt(t.start, t.startTime) + (t.due ? ' – ' : ' 起')) : '', t.due ? A.mdt(t.due, t.dueTime) : t.start ? '' : '未定'];
    const sel = A.sel(s0, STATUS, v => { if (v === '完成') A.fx.gone = k; else A.fx.mark(k); A.patch('tasks', t.id, stP(v)); }, { id: 'ts-' + t.id }); sel.setAttribute('aria-label', '狀態'); sel.className = '';
    return h('div', { class: 'tl-r' + (done ? ' done' : '') + (g && g[0] ? ' ' + g[0] : ''), 'data-k': k, 'data-d': t.due || t.start || null, onclick: open },
      h('button', { class: 'chk' + (done ? ' on' : ''), type: 'button', disabled: !S.canWrite || null, 'aria-label': (done ? '改回未完成：' : '標記完成：') + (t.title || ''), onclick: e => { e.stopPropagation(); if (done) { A.fx.mark(k); A.patch('tasks', t.id, stP('進行中')); } else finishRow(e, { k, t: t.title || '工項', main: ['完成', () => A.patch('tasks', t.id, stP('完成')), () => A.patch('tasks', t.id, stP(s0)), 'task'] }); } }),
      h('div', { class: 'tl-n' }, h('button', { type: 'button', onclick: e => { e.stopPropagation(); open(); } }, t.title || '未命名'), t.crit ? [' ', h('em', null, '關鍵')] : '', h('span', { class: 'tl-c' }, t.cat && t.cat !== '其他' ? t.cat : ''), editDot(k),
        rk.length ? h('small', { class: 'w' }, '前置延誤：' + rk.join('、')) : dep.length ? h('small', null, '前置：' + dep.join('、')) : ''),
      os || done || !me || !S.canWrite ? h('span', { class: 'tl-o' + (os || done ? '' : ' none'), title: os || null }, os || (done ? '' : '未指派')) : h('span', { class: 'tl-o' }, h('button', { class: 'me1', type: 'button', title: '還沒有人負責，按一下由我來', onclick: e => { e.stopPropagation(); A.fx.mark(k); A.patch('tasks', t.id, { owners: [me] }); } }, '我來')),
      h('span', { class: 'tl-s', onclick: stop }, sel), S.canWrite ? h('button', { class: 'tl-d', type: 'button', title: '改期限', onclick: e => { e.stopPropagation(); pickDate(e.currentTarget, t.due, save); } }, dt) : h('span', { class: 'tl-d' }, dt),
      g ? h('span', { class: 'due' }, g[0] ? g[1] : A.diff(t.due, td) + ' 天後') : h('span')); };
  const box = h('div', { class: 'tl' }); let line = st || !by.a;
  keys.forEach(k => { const [n, r] = cap(k), rows = by[k].sort((a, b) => { const x = a.due || a.start || '9', y = b.due || b.start || '9'; return (x < y ? -1 : x > y ? 1 : 0) * (k === 'z' ? -1 : 1); });
    if (!line && k !== 'a') { line = true; box.append(nowLine()); }
    box.append(h('section', { class: 'tl-g' + (k === 'a' ? ' late' : '') }, h('h3', null, n, r ? h('small', null, r) : '', h('span', null, rows.length + ' 項')), rows.map(row))); });
  return box;
}
const GX_WD = '日一二三四五六', CATK = { 會議: 2, 議題導讀: 3, 文宣與紀錄: 1, 交付文件: 5 }, catK = c => CATK[c] || 0;
function gxPref(k, d) { try { return localStorage.getItem(k) || d; } catch (_) { return d; } }
function gxSave(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
S.gZoom = gxPref('gt-gz', 'week'); S.gLinks = gxPref('gt-gl', '1') === '1'; S.gCrit = gxPref('gt-gc', '0') === '1'; S.gOwn = gxPref('gt-go', '1') === '1';
S.gFold = new Set(gxPref('gt-gf', '').split('|').filter(Boolean));
// 依工項名稱長度估工項欄寬：讓大部分名稱一行放得下，太長的折成兩行
function gxAutoLW(ts) {
  const c = gxAutoLW.c || (gxAutoLW.c = document.createElement('canvas').getContext('2d')); c.font = '15px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const ws = ts.filter(t => t.due || t.start).map(t => c.measureText((t.title || '') + (t.crit ? '　關鍵' : '')).width).sort((a, b) => a - b);
  if (!ws.length) return 260; const p = ws[Math.floor(ws.length * 0.85)] || ws[ws.length - 1];
  return Math.round(Math.max(260, Math.min(400, p + 58)));
}
function ganttView(ts) {
  const td = today(), mob = window.innerWidth < 700, zoom = S.gZoom;
  const LW = mob ? 150 : (Number(gxPref('gt-lw', '0')) || gxAutoLW(ts));
  let DW = zoom === 'day' ? (mob ? 22 : 26) : zoom === 'week' ? (mob ? 7 : 9) : (mob ? 3 : 3.4);
  const dated = ts.filter(t => (t.due || t.start) && (!S.gCrit || t.crit)), und = ts.filter(t => !(t.due || t.start)).length;
  const chk = (k, key, label) => { const c = h('input', { type: 'checkbox' }); c.checked = S[k]; c.addEventListener('change', () => { c.blur(); S[k] = c.checked; gxSave(key, c.checked ? '1' : '0'); A.render(); }); return h('label', { class: 'gx-chk' }, c, label); };
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': '時間縮放' }, [['day', '日'], ['week', '週'], ['month', '月']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(zoom === k), onclick: () => { S.gZoom = k; S.gScroll = null; gxSave('gt-gz', k); A.render(); } }, t)));
  const own = h('input', { type: 'checkbox' }); own.checked = S.gOwn; own.addEventListener('change', () => { own.blur(); S.gOwn = own.checked; gxSave('gt-go', own.checked ? '1' : '0'); A.render(); });
  const box = h('div', { class: 'gx-box' + (zoom === 'month' ? ' gx-m' : '') });
  const toToday = sm => { const t = box.querySelector('.gx-line.today'); if (t) box.scrollTo({ left: Math.max(0, parseFloat(t.style.left) - LW - (box.clientWidth - LW) / 3), behavior: sm === true && A.fx.on() ? 'smooth' : 'auto' }); };
  const sub = h('span', { class: 'gx-sub' });
  const lgd = (cls, t) => h('span', null, h('i', { class: cls }), t);
  const top = h('div', { class: 'gx-top' }, seg, tx('回到今天', () => toToday(true)), sub, h('div', { class: 'gx-ctl' },
    tx(S.gOpt ? '收起選項' : '選項與圖例', () => { S.gOpt = !S.gOpt; A.render(); }), btn('匯出 PDF', () => A.ganttExport('pdf'), 'sm'), btn('列印', () => A.ganttExport('print'), 'sm')));
  const lg = S.gOpt ? h('div', { class: 'gx-opt' }, h('div', { class: 'gx-lg' }, h('label', { class: 'gx-chk' }, own, '顯示負責人'), chk('gLinks', 'gt-gl', '顯示前後關係線'), chk('gCrit', 'gt-gc', '只看關鍵工項')),
    h('div', { class: 'gx-lg' }, lgd('gx-dot st-未開始', '未開始'), lgd('gx-dot st-進行中', '進行中（深色是已經過的天數）'), lgd('gx-dot st-待確認', '待確認'), lgd('gx-dot st-完成', '完成'), lgd('sw late', '逾期'), lgd('msl', '契約交付期限'), lgd('lnk', '前置 → 後續'))) : '';
  const wrap = h('div', { class: 'gx bz' }, top, lg, box);
  if (!dated.length) { box.append(emptyBox('沒有填日期的工項', '在工項裡填上開始與期限，就會出現在甘特圖上。')); return wrap; }
  let min = td, max = td;
  dated.forEach(t => { const s = t.start || t.due, e = t.due || t.start; if (s < min) min = s; if (e > max) max = e; if (s > max) max = s; });
  // 「月」看全案；「日、週」只到自己工項的期間，免得被 117 年的期程拉得太長。展開全案期程時也拉到全長
  const ex = A.exPhases(), exKey = '+' + A.EXT_CAT, exOn = S.gFold.has(exKey), pk = new Map(ex.map((p, i) => [p.name, PK[i % PK.length]]));
  if (zoom === 'month' || exOn) ex.forEach(p => { if (p.a < min) min = p.a; if (p.b > max) max = p.b; });
  if (zoom === 'day') { min = A.addDays(min, -2); max = A.addDays(max, 5); }
  else if (zoom === 'week') { min = monOf(min); max = A.addDays(monOf(max), 13); }
  else { min = min.slice(0, 8) + '01'; max = A.addDays(A.addDays(max.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1); }
  const days = A.diff(max, min) + 1;
  const ve = document.getElementById('view'), cs = getComputedStyle(ve), avail = (ve.clientWidth || 1000) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (mob ? 32 : 40) - LW;
  if (avail > 0 && days * DW < avail) DW = avail / days;
  const W = Math.floor(days * DW), x = d => A.diff(d, min) * DW;
  sub.textContent = A.roc(min) + ' – ' + A.roc(max) + (und ? '，另有 ' + und + ' 項沒有日期' : '');
  const dates = [], grid = [], off = [];
  for (let i = 0; i < days; i++) { const d = A.addDays(min, i), dt = A.parse(d); dates.push(d);
    if (zoom !== 'month' && A.isOff(d)) off.push(`transparent ${i * DW}px,var(--gx-off) ${i * DW}px,var(--gx-off) ${(i + 1) * DW}px,transparent ${(i + 1) * DW}px`);
    if ((zoom !== 'month' && dt.getDay() === 1) || (zoom === 'month' && dt.getDate() === 1)) grid.push(`transparent ${i * DW}px,var(--gx-gl) ${i * DW}px,var(--gx-gl) ${i * DW + 1}px,transparent ${i * DW + 1}px`); }
  const layers = []; if (grid.length) layers.push(`linear-gradient(to right,${grid.join(',')})`); if (zoom === 'day') layers.push(`repeating-linear-gradient(to right,transparent 0 ${DW - 1}px,var(--gx-gl2) ${DW - 1}px ${DW}px)`); if (off.length) layers.push(`linear-gradient(to right,${off.join(',')})`);
  const bg = layers.join(',');
  const inner = h('div', { class: 'gx-in', style: 'width:' + (LW + W) + 'px;--lw:' + LW + 'px' });
  const mon = h('div', { class: 'gx-mon' }), dn = h('div', { class: 'gx-dn' });
  let cur = '', sp = null, cnt = 0;
  dates.forEach(d => { const m = d.slice(0, 7); if (m !== cur) { if (sp) sp.style.width = cnt * DW + 'px'; cur = m; cnt = 0; const y = +d.slice(0, 4), mm = +d.slice(5, 7); sp = h('div', { class: mm === 1 ? 'y' : null }, h('span', null, zoom === 'month' && DW * 31 < 70 ? mm + '月' : (mm === 1 || !sp ? (y - 1911) + ' 年 ' : '') + mm + ' 月')); mon.append(sp); } cnt++; });
  if (sp) sp.style.width = cnt * DW + 'px';
  const dls = S.project.startDate ? A.deliverables().map(v => ({ n: v.name, d: A.delivDue(v) })).filter(v => v.d >= min && v.d <= max) : [];
  if (zoom === 'day') dates.forEach(d => { const dt = A.parse(d); dn.append(h('div', { class: (A.isOff(d) ? 'off' : '') + (d === td ? ' td' : '') + (dls.some(v => v.d === d) ? ' ms' : '') + (dt.getDay() === 1 ? ' mon' : ''), style: 'width:' + DW + 'px', title: A.md(d) + '（' + GX_WD[dt.getDay()] + '）' }, h('b', null, String(dt.getDate())), h('small', null, GX_WD[dt.getDay()]))); });
  else if (zoom === 'week') for (let i = 0; i < days; i += 7) { const n = Math.min(7, days - i), d = dates[i]; dn.append(h('div', { class: dates.slice(i, i + n).includes(td) ? 'td' : '', style: 'width:' + n * DW + 'px', title: A.md(d) + ' 起的一週' }, A.md(d))); }
  const rsz = mob ? '' : h('span', { class: 'gx-rsz', title: '拖曳調整工項欄寬；點兩下恢復自動' });
  const head = h('div', { class: 'gx-head' }, h('div', { class: 'gx-lab' }, '工項', rsz), h('div', { class: 'gx-days' }, mon, zoom === 'month' ? '' : dn));
  if (rsz) {
    rsz.addEventListener('dblclick', () => { try { localStorage.removeItem('gt-lw'); } catch (_) {} A.render(); });
    rsz.addEventListener('pointerdown', e => { e.preventDefault(); const x0 = e.clientX; let w = LW; S.dragging = true; document.body.classList.add('gx-resizing');
      const mv = ev => { w = Math.max(180, Math.min(640, LW + ev.clientX - x0)); inner.style.setProperty('--lw', w + 'px'); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); S.dragging = false; document.body.classList.remove('gx-resizing'); gxSave('gt-lw', String(Math.round(w))); A.pendingRender = false; A.render(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  }
  inner.append(head);
  const body = h('div', { class: 'gx-body' });
  const track = () => h('div', { class: 'gx-track', style: 'width:' + W + 'px' + (bg ? ';background-image:' + bg : '') });
  const late = t => !A.isExt(t) && t.due && t.due < td && t.status !== '完成';
  const pos = {};
  const taskRow = t => {
    const tr = track(), s = t.start || t.due, e = t.due || t.start, a = s <= e ? s : e, b = s <= e ? e : s;
    const os = (t.owners || []).map(A.pname).filter(Boolean), st = t.status || '未開始';
    const bl = x(a) + 1, bw = Math.max(x(b) - x(a) + DW - 2, 6);
    const ext = A.isExt(t), nm = ext ? exName(t) : t.title; const bar = h('div', { class: 'gx-bar st-' + st + (st === '完成' ? ' done' : '') + (late(t) ? ' late' : '') + ' k' + (ext ? pk.get(t.phase || '未分階段') || 0 : catK(t.cat)), style: 'left:' + bl + 'px;width:' + bw + 'px' + (st === '進行中' ? ';--p:' + Math.max(0, Math.min(100, (A.diff(td, a) + 1) / (A.diff(b, a) + 1) * 100)).toFixed(1) + '%' : ''), title: nm + '\n' + (ext ? t.phase || A.EXT_CAT : os.join('、') || '未指派') + '｜' + st + '\n' + (t.start ? A.mdt(t.start, t.startTime) : '—') + ' → ' + (t.due ? A.mdt(t.due, t.dueTime) : '—') + (t.crit ? '\n關鍵工項' : '') });
    if (st === '完成' && bw >= 18) bar.append(h('span', { class: 'gx-ok' }, '✓'));
    tr.append(bar);
    const tx = h('span', { class: 'gx-tx' + (late(t) ? ' late' : '') }, h('b', null, t.due ? A.md(t.due) : ''), S.gOwn ? os.join('、') : '');
    if (bl + bw + (S.gOwn && os.length ? 150 : 50) > W) { tx.classList.add('lft'); tx.style.right = (W - bl + 6) + 'px'; } else tx.style.left = (bl + bw + 6) + 'px';
    tr.append(tx);
    const rk = st === '完成' ? [] : A.depRisk(t);
    const rowEl = h('div', { class: 'gx-row t' + (st === '完成' ? ' done' : ''), 'data-k': 'task:' + t.id, onclick: () => A.openDrawer('task', t.id) },
      h('div', { class: 'gx-lab', title: nm + (rk.length ? '\n前置延誤：' + rk.join('、') : '') }, h('i', { class: 'gx-dot st-' + st, title: st }), h('span', { class: late(t) || rk.length ? 'lt' : '' }, nm), t.crit ? h('em', { class: 'gx-cr' }, '關鍵') : ''), tr);
    pos[t.id] = { row: rowEl, x1: bl, x2: bl + bw };
    return rowEl;
  };
  const byStart = (p, q) => { const a = p.start || p.due, b = q.start || q.due; return a < b ? -1 : a > b ? 1 : (p.due < q.due ? -1 : 1); };
  // 最上面一列是全案期程的階段帶，方便對照自己的工項落在哪個階段；展開才看到每一項
  if (ex.length) {
    const tr = track();
    ex.forEach(p => { const a = p.x1 < min ? min : p.x1, b = p.x2 > max ? max : p.x2; if (a > b) return;
      tr.append(h('button', { type: 'button', class: 'gx-ph k' + pk.get(p.name) + (p.st ? ' ' + p.st : ''), style: 'left:' + (x(a) + 1) + 'px;width:' + Math.max(x(b) - x(a) + DW - 2, 4) + 'px', title: p.name + '\n' + exRange(p) + '\n點一下看這個階段', onclick: e => { e.stopPropagation(); exJump(p.name); } }, h('span', null, p.name))); });
    const btn = h('button', { class: 'gx-tw', type: 'button', 'aria-expanded': String(exOn), onclick: e => { e.stopPropagation(); exOn ? S.gFold.delete(exKey) : S.gFold.add(exKey); S.gScroll = null; gxSave('gt-gf', [...S.gFold].join('|')); A.render(); } }, h('i'), h('span', null, A.EXT_CAT));
    body.append(h('div', { class: 'gx-row g plan' }, h('div', { class: 'gx-lab' }, btn, h('small', null, ex.reduce((n, p) => n + p.items.filter(t => !t.off).length, 0) + ' 項')), tr));
    if (exOn) ex.forEach(p => p.items.forEach(t => body.append(taskRow(t))));
  }
  const cats = CATS.concat([...new Set(dated.map(t => t.cat || '其他'))].filter(c => !CATS.includes(c)));
  cats.forEach(c => {
    const items = dated.filter(t => (t.cat || '其他') === c); if (!items.length) return;
    const open = !S.gFold.has(c), dc = items.filter(t => t.status === '完成').length;
    const btn = h('button', { class: 'gx-tw', type: 'button', 'aria-expanded': String(open), onclick: e => { e.stopPropagation(); open ? S.gFold.add(c) : S.gFold.delete(c); gxSave('gt-gf', [...S.gFold].join('|')); A.render(); } }, h('i'), h('u', { class: 'k' + catK(c) }), h('span', null, c));
    const tr = track(), ss = items.map(t => t.start || t.due).sort(), ee = items.map(t => t.due || t.start).sort();
    const sb = h('div', { class: 'gx-sum', style: 'left:' + (x(ss[0]) + 1) + 'px;width:' + Math.max(x(ee[ee.length - 1]) - x(ss[0]) + DW - 2, 6) + 'px', title: c + '\n' + A.md(ss[0]) + ' → ' + A.md(ee[ee.length - 1]) + '\n完成 ' + dc + '/' + items.length }, h('i', { style: 'width:' + (dc / items.length * 100) + '%' }));
    tr.append(sb);
    body.append(h('div', { class: 'gx-row g' }, h('div', { class: 'gx-lab' }, btn, h('small', null, dc + '/' + items.length)), tr));
    if (open) items.sort(byStart).forEach(t => body.append(taskRow(t)));
  });
  const pill = (cls, txt, d, tip) => { const p = h('div', { class: 'gx-pill ' + cls, title: tip }); [...txt].forEach(ch => p.append(h('span', null, ch))); p.style.left = (LW + x(d) + DW / 2) + 'px'; body.append(p); };
  dls.forEach(v => { body.append(h('div', { class: 'gx-line dl', style: 'left:' + (LW + x(v.d) + DW / 2 - 1) + 'px', title: v.n + ' ' + A.roc(v.d) })); pill('dl', v.n.replace(/（.*$/, ''), v.d, v.n + ' ' + A.roc(v.d)); });
  if (td >= min && td <= max) { body.prepend(h('div', { class: 'gx-band', style: 'left:' + (LW + x(td)) + 'px;width:' + Math.max(DW, 2) + 'px' }));
    body.append(h('div', { class: 'gx-line today', style: 'left:' + (LW + x(td) + DW / 2 - 1) + 'px' })); pill('today' + (zoom === 'day' ? '' : ' sm'), '今天', td, '今天 ' + A.md(td)); }
  inner.append(body); box.append(inner);
  box.addEventListener('scroll', () => { S.gScroll = box.scrollLeft; });
  const draw = () => { const o = body.querySelector('.gx-links'); if (o) o.remove(); return S.gLinks ? gxLinks(body, pos, W, LW, dated) : 0; };
  A.onXp = () => setTimeout(draw, A.fx.on() ? 270 : 0);
  setTimeout(() => { if (!box.isConnected) return; const hid = draw(); if (hid) sub.textContent += '，' + hid + ' 條連線因收合或篩選沒有畫'; if (S.gScroll != null) box.scrollLeft = S.gScroll; else toToday(); gxHead(); }, 0);
  return wrap;
}
function gxHead() {
  const box = document.querySelector('.gx-box'), hd = box && box.querySelector('.gx-head'); if (!hd) return;
  const r = box.getBoundingClientRect(), y = Math.min(Math.max(0, r.height - hd.offsetHeight - 40), Math.max(0, A.topGap() - 12 - r.top));
  hd.style.transform = y ? 'translateY(' + y + 'px)' : ''; hd.classList.toggle('stuck', y > 0);
  const ps = box.querySelectorAll('.gx-pill'); if (!ps.length) return;
  const bd = ps[0].parentElement.getBoundingClientRect(), t0 = Math.max(bd.top, hd.getBoundingClientRect().bottom), b0 = Math.min(bd.bottom, window.innerHeight), mid = (t0 + b0) / 2 - bd.top;
  ps.forEach(p => { const lh = p.offsetHeight || 60; p.style.top = Math.max(4, Math.min(bd.height - lh - 4, mid - lh / 2)) + 'px'; });
}
document.addEventListener('scroll', () => { requestAnimationFrame(gxHead); }, { passive: true, capture: true });
let gxRz = 0; window.addEventListener('resize', () => { clearTimeout(gxRz); gxRz = setTimeout(() => { if (S.page === 'schedule' && S.schedView === 'gantt') A.render(); }, 200); });
function exportTasks() {
  const all = A.ours().sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1)).concat(S.tasks.filter(A.isExt).sort(exSort));
  A.exportCSV('國土通檢_工項', [['分類', '工項', '負責人', '開始', '期限', '狀態', '關鍵', '備註', '階段'], ...all.map(t => [A.isExt(t) ? A.EXT_CAT : t.cat || '', t.title, (t.owners || []).map(A.pname).join('、'), A.roc(t.start) + (t.start && t.startTime ? ' ' + t.startTime : ''), A.roc(t.due) + (t.due && t.dueTime ? ' ' + t.dueTime : ''), t.status || '', t.crit ? '是' : '', t.note || '', t.phase || ''])]);
}
A.newTask = async function (preset) {
  const id = A.newId(); const me = A.meId();
  const data = Object.assign({ title: '新工項', cat: '其他', status: '未開始', owners: me ? [me] : [], start: '', due: '', note: '', crit: false, createdAt: new Date().toISOString() }, preset || {});
  if (await A.put('tasks', id, data)) A.openDrawer('task', id);
};

/* ---------- 會議 ---------- */
S.mType = '';
/* ---------- 會議改期風險 ---------- */
const MEET_GAP = 5; // 兩場有會前作業的會議至少相隔幾個工作天
const mkey = s => String(s || '').replace(/[\s　]/g, '');
// 會議名稱的關鍵字（第1次工作會議、研商1、諮詢②…），用來找可能相關的工項
function meetKeys(m) {
  const t = mkey(m.title), ks = [];
  let r = t.match(/第(\d+)次(工作會議|研商會議|諮詢會議)/); if (r) ks.push('第' + r[1] + '次' + r[2]);
  r = t.match(/(研商|諮詢|座談|公聽)會?議?([0-9①-⑩]+)/); if (r) ks.push(r[1] + r[2]);
  const base = t.replace(/（.*$/, ''); if (base.length >= 4) ks.push(base);
  return [...new Set(ks)];
}
A.relatedTasks = function (m) {
  const ks = meetKeys(m), out = [];
  A.ours().forEach(t => {
    if (t.meeting === m.id) { out.push({ t, linked: true }); return; }
    if (t.meeting || t.status === '完成' || !m.date) return;
    const d = t.due || t.start; if (!d || Math.abs(A.diff(d, m.date)) > 30) return;
    const tt = mkey(t.title); if (ks.some(k => tt.includes(k))) out.push({ t, linked: false });
  });
  return out;
};
A.meetRisks = function (m, date) {
  date = date || m.date; const out = []; if (!date || held(m)) return out;
  const td = today();
  if (A.isOff(date)) out.push({ lv: 'warn', txt: '開會日是' + (A.holidaySet()[date] ? '國定假日' : '週末') });
  if (m.latest && date > m.latest) out.push({ lv: 'bad', txt: '超過最晚召開日 ' + A.md(m.latest) });
  const t = A.typeOf(m.type), steps = (t && t.steps) || [];
  steps.forEach(s => { if (m.prep && m.prep[s.id]) return; const due = A.backWorkdays(date, Number(s.offset) || 0);
    if (due < td) out.push({ lv: 'bad', txt: s.name + '來不及（應在 ' + A.md(due) + ' 前）' });
    else { const n = A.workdaysBetween(td, due); if (n <= 1) out.push({ lv: 'warn', txt: s.name + (n === 0 ? '今天就要完成' : '只剩 1 個工作天') }); } });
  if (steps.length) S.meetings.forEach(o => { if (o.id === m.id || !o.date || held(o)) return; const ot = A.typeOf(o.type); if (!ot || !(ot.steps || []).length) return;
    const g = o.date < date ? A.workdaysBetween(o.date, date) : A.workdaysBetween(date, o.date);
    if (g < MEET_GAP) out.push({ lv: g <= 2 ? 'bad' : 'warn', txt: '與「' + (o.title || '會議') + '」' + (g === 0 ? '同一天' : '只相隔 ' + g + ' 個工作天') }); });
  return out;
};
const riskList = rs => rs.length ? h('div', { class: 'rk-list' }, rs.map(r => h('div', { class: 'rk ' + r.lv }, ic(I_ALERT), r.txt))) : '';
// 改日期前先檢查：有風險或有相關工項，就在原位列出來再確認
A.changeMeetingDate = function (m, nd) {
  if (!nd || nd === m.date) return;
  const rs = A.meetRisks(m, nd), rel = m.date ? A.relatedTasks(m) : [], delta = m.date ? A.diff(nd, m.date) : 0, k = 'meeting:' + m.id;
  if (!rs.length && !(rel.length && delta)) { A.fx.mark(k); A.patch('meetings', m.id, { date: nd }); return; }
  const checks = rel.map(x => { const c = h('input', { type: 'checkbox' }); c.checked = x.linked; return [x.t, c]; }), sh = d => (d ? A.md(A.addDays(d, delta)) : '');
  const body = [riskList(rs), rel.length && delta ? h('div', null, h('p', { class: 'cap' }, '相關工項要一起' + (delta > 0 ? '延後 ' : '提前 ') + Math.abs(delta) + ' 天嗎？有勾的才會移動。'),
    checks.map(([t, c]) => h('label', { class: 'rk-t' }, c, h('span', null, t.title), h('small', null, (t.start ? A.md(t.start) + '–' : '') + A.md(t.due) + ' → ' + (t.start ? sh(t.start) + '–' : '') + sh(t.due))))) : ''];
  const ok = async close => { close(); A.fx.mark(k); await A.patch('meetings', m.id, { date: nd }); let n = 0;
    for (const [t, c] of checks) if (c.checked && delta) { const d = { meeting: m.id }; if (t.start) d.start = A.addDays(t.start, delta); if (t.due) d.due = A.addDays(t.due, delta); A.fx.mark('task:' + t.id); await A.patch('tasks', t.id, d); n++; }
    A.toast('已改到 ' + A.md(nd) + (n ? '，' + n + ' 個工項一起移動' : '')); };
  A.sheet((m.date ? A.md(m.date) + ' 改到 ' : '改到 ') + A.mdw(nd), m.title || '會議', body, close => [btn('取消', () => { close(); A.refreshDrawer(); }, 'sm'), btn(rs.length ? '仍要改期' : '確定改期', () => ok(close), 'sm solid')], document.querySelector('#view .open[data-k="' + CSS.escape(k) + '"]') ? null : document.querySelector('#view [data-k="' + CSS.escape(k) + '"]'));
};

/* 會議：下一場放最上面，再來是日期過了沒標記的，然後才是清單 */
A.pages.meetings = function (frag) {
  if (!S.mView) { try { S.mView = localStorage.getItem('gt-mv') || 'list'; } catch (_) { S.mView = 'list'; } }
  const dv = S.mView === 'dec', td = today(), w = S.canWrite;
  const nOpen = S.ready ? allDecisions().filter(x => !x.d.done).length : 0;
  frag.append(pageHead('會議', tabBar([['list', '場次'], ['dec', '決議列管', nOpen]], S.mView, k => { S.mView = k; try { localStorage.setItem('gt-mv', k); } catch (_) {} }),
    dv ? [btn('匯出 Word', () => A.decisionsDoc()), btn('匯出 Excel', exportDecisions)] : [btn('匯出 Excel', exportMeetings), w ? btn('新增會議', () => A.newMeeting()) : '']));
  if (!readyGate(frag)) return;
  if (dv) { decisionsView(frag); return; }
  if (!S.meetings.length) { frag.append(emptyBox('還沒有會議', '填上類型與開會日期，系統會依後台範本往前推會前作業的日期。', w ? btn('新增會議', () => A.newMeeting()) : null)); return; }
  const nm = nextMeet(), left = h('div'), pend = A.meetPending().sort((a, c) => (a.date < c.date ? -1 : 1)), hit = m => !S.mType || m.type === S.mType;
  if (nm && hit(nm)) { const rs = A.meetRisks(nm), t = A.typeOf(nm.type), n = A.diff(nm.date, td);
    left.append(h('section', { class: 'bz' }, h('div', { class: 'nm', 'data-k': 'meeting:' + nm.id }, h('div', null, h('span', { class: 'nm-k' }, '下一場'), h('h2', null, (nm.title || '會議').split(/(?=（)/).map(s => h('span', { class: 'nb' }, s)), editDot('meeting:' + nm.id)),
      h('div', { class: 'nm-w' }, [A.mdw(nm.date) + (nm.time ? ' ' + nm.time : ''), nm.place, t ? t.name : '', (nm.issues || []).length ? '議題 ' + nm.issues.join('、') : ''].filter(Boolean).join('　'))), h('div', { class: 'nm-n' }, n ? String(n) : '今天', n ? h('small', null, '天後') : ''),
      h('div', { class: 'nm-x' }, prepLine(nm, true), riskList(rs), h('div', { class: 'nm-a' }, btn('打開', () => A.openDrawer('meeting', nm.id), 'sm'), btn('LINE 通知文字', () => A.lineMeetingModal(nm), 'sm'), w ? btn('改日期', e => pickDate(e.currentTarget, nm.date, nd => A.changeMeetingDate(nm, nd)), 'sm') : ''))))); }
  if (pend.some(hit)) left.append(h('section', { class: 'bz' }, h('div', { class: 'tdo-h' }, h('h2', null, '日期過了，還沒標記', h('b', null, String(pend.filter(hit).length)))), A.todo(A.addDays(td, -1)).filter(x => x.k.startsWith('meeting:') && hit(A.byId('meetings', x.k.slice(8)))).map(pendRow)));
  // 清單
  const list = S.meetings.filter(hit), row = m => { const t = A.typeOf(m.type), mi = m.minutes || {}, ds = (mi.decisions || []).filter(d => d.text), o = ds.filter(d => !d.done).length, rs = A.meetRisks(m), has = mi.latest || mi.summary || ds.length || (mi.files || []).length;
    return h('button', { class: 'rowx', type: 'button', 'data-k': 'meeting:' + m.id, 'data-d': m.date || null, onclick: () => A.openDrawer('meeting', m.id) }, h('span', { class: 'dd' }, m.date ? A.mdw(m.date) : '未定'),
      h('span', { style: 'min-width:0' }, h('b', null, m.title || '未命名會議', editDot('meeting:' + m.id), h('small', null, [t ? t.name : '未分類', m.place, (m.issues || []).length ? '議題 ' + m.issues.join('、') : ''].filter(Boolean).join('　'))), !held(m) && m.date >= td ? riskList(rs) : '',
        !held(m) && m.date >= td && A.prep(m).length ? h('div', { class: 'steps' }, A.prep(m).map(p => h('span', { class: p.st }, p.name + (p.done || !p.due ? '' : ' ' + A.md(p.due))))) : ''),
      held(m) ? has ? h('span', { class: 'tag' }, ds.length ? '決議 ' + ds.length + (o ? '，' + o + ' 條沒辦結' : '，都辦結了') : '有紀錄') : h('span', { class: 'tag t-warn' }, '還沒有紀錄') : m.date ? h('span', { class: 'tag' }, m.date < td ? '還沒標記' : A.diff(m.date, td) + ' 天後') : h('span', { class: 'tag' }, m.status || '規劃中')); };
  const by = (a, c) => (a.date < c.date ? -1 : 1), grp = [['接下來', list.filter(m => m.date >= td && !held(m) && m !== nm).sort(by)], ['還沒排日期', list.filter(m => !m.date && !held(m))], ['開過的', list.filter(held).sort((a, c) => ((a.date || '') < (c.date || '') ? 1 : -1))]];
  const typ = A.sel(S.mType, [['', '全部類型'], ...types().map(t => [t.id, t.name + '　' + S.meetings.filter(m => m.type === t.id && held(m)).length + (Number(t.quota) ? ' / ' + t.quota : '')])], v => { S.mType = v; A.render(); }, { sm: true, id: 'm-typ' }); typ.disabled = false;
  let first = true; grp.forEach(([g, ms]) => { if (!ms.length) return; left.append(h('section', { class: 'bz' }, h('div', { class: 'tdo-h' }, h('h2', null, g, h('b', null, String(ms.length))), first ? h('div', { class: 'r' }, typ) : ''), ms.map(row))); first = false; });
  if (first) left.append(h('section', { class: 'bz' }, h('div', { class: 'tdo-h' }, typ), h('p', { class: 'nothing' }, '這一類還沒有會議。')));
  // 右欄：公聽會在哪裡辦（立體臺灣）、各類場次
  const pub = S.meetings.filter(isHear).sort((a, c) => ((a.date || '9') < (c.date || '9') ? -1 : 1)), pt = types().find(x => /公聽/.test(x.name)), pq = hearQuota(), stage = h('div', { class: 'stage2' }), right = h('div'), hot = n => { if (A.relief) A.relief.hot(n); };
  if (pq || pub.length) { if (A.relief) A.relief.mount(stage, { view: 'stand', pad: [84, 12, 12, 12], marks: hearMarks() });
    right.append(h('section', { class: 'bz' }, chead('公聽會', '', h('span', { class: 'pg' }, h('b', { 'data-nk': 'hear' }, String(pub.filter(held).length)), h('i', null, ' / ' + (pq || pub.length)))), A.relief ? stage : '',
      h('div', { class: 'hr-l' }, pub.map(m => h('button', { type: 'button', class: 'hr-r' + (held(m) ? ' done' : m.date ? '' : ' none'), 'data-d': m.date || null, onclick: () => A.openDrawer('meeting', m.id), onpointerenter: () => hot(m.county), onpointerleave: () => hot('') }, h('u'), m.county || m.title || '公聽會', h('span', null, m.date ? A.mdw(m.date) : '還沒排日期')))),
      w && pt && pub.length < pq ? h('p', { class: 'cap' }, tx('新增一場公聽會', () => A.newMeeting({ type: pt.id, title: '公聽會' }))) : '')); }
  right.append(h('section', { class: 'bz' }, chead('各類場次', '', h('span', { class: 'pg' }, h('b', { 'data-nk': 'meet' }, String(A.heldCount())), h('i', null, ' / ' + A.quotaTotal()))), meetingMatrix()));
  frag.append(h('div', { class: 'mt2' }, left, right)); if (A.relief && (pq || pub.length)) frag.append(h('p', { class: 'src' }, A.relief.src));
};
function exportMeetings() {
  A.exportCSV('國土通檢_會議', [['日期', '會議', '類型', '地點', '縣市', '狀態', '議題', '摘要', '決議'], ...S.meetings.map(m => { const mi = m.minutes || {}; return [A.roc(m.date), m.title, (A.typeOf(m.type) || {}).name || '', m.place || '', m.county || '', m.status || '', (m.issues || []).join('、'), mi.summary || '', (mi.decisions || []).map((d, i) => (i + 1) + '. ' + d.text + (d.owner ? '（' + A.pname(d.owner) + '）' : '')).join('\n')]; })]);
}
A.newMeeting = async function (preset) {
  const id = A.newId(); const t0 = types()[0];
  const data = Object.assign({ title: '新會議', type: S.mType || (t0 ? t0.id : ''), date: '', time: '', place: '', county: '', status: '規劃中', issues: [], prep: {}, minutes: { summary: '', decisions: [], files: [], paths: [] } }, preset || {});
  if (await A.put('meetings', id, data)) A.openDrawer('meeting', id);
};

/* ---------- 議題 ---------- */
try { S.issBy = localStorage.getItem('gt-iby') || 'no'; } catch (_) { S.issBy = 'no'; }
A.pages.issues = function (frag) {
  if (S.issView == null) { try { S.issView = localStorage.getItem('gt-iv') || 'list'; } catch (_) { S.issView = 'list'; } }
  if (!['agency', 'list', 'tl'].includes(S.issView)) S.issView = 'list';
  const v = S.issView, w = S.canWrite;
  frag.append(pageHead('議題', tabBar([['list', '分工與進度'], ['tl', '導讀重點', S.ready ? A.keyPoints().length : 0], ['agency', '署方議題', S.ready ? agIssues().length : 0]], v, k => { S.issView = k; try { localStorage.setItem('gt-iv', k); } catch (_) {} }),
    !w ? '' : v === 'agency' ? btn('新增署方議題', agNew) : v === 'list' && S.issues.length ? btn('依議題數自動分配', autoAllocate) : ''));
  if (!readyGate(frag)) return;
  if (v === 'tl') { keyTimeline(frag); return; }
  if (v === 'agency') { agencyBody(frag); return; }
  const cks = [...ckI()].sort((a, b) => a.no - b.no); if (!cks.length) { frag.append(emptyBox('議題清單還沒建立', '請管理者建立 24 項議題與報告頁碼，之後就能分配導讀。')); return; }
  const al = A.allocation(), un = cks.filter(i => !A.person(i.reader)).length, dn = cks.filter(i => DONE_ST.includes(i.status)).length, bd = S.allocView === 'board', td = today();
  // 每個人分到哪幾題、讀到哪裡
  frag.append(h('section', { class: 'bz' }, h('div', { class: 'tdo-h' }, h('h2', null, '每個人的進度'), al.some(x => x.n !== x.target) || un ? h('small', { class: 't-warn' }, [al.filter(x => x.n !== x.target).map(x => x.p.name + ' ' + x.n + ' 題（份額應為 ' + x.target + '）').join('，'), un ? '還有 ' + un + ' 題沒分配' : ''].filter(Boolean).join('，')) : '',
    h('div', { class: 'r' }, w ? tx(bd ? '收起分配表' : '拖曳分配', () => { S.allocView = bd ? '' : 'board'; A.render(); if (!bd) A.fx.unfold(document.querySelector('.abw')); }) : '')), h('div', { class: 'pad' }, readingStrip()), bd ? h('div', { class: 'abw' }, allocBoard()) : ''));
  const by = S.issBy, row = i => { const k = 'issue:' + i.id, st = i.status || '未開始', ok = DONE_ST.includes(st), n = A.planIssueCount(i.no), dis = S.meetings.filter(m => (m.issues || []).map(Number).includes(Number(i.no))).length, open = () => A.openDrawer('issue', i.id), stop = e => e.stopPropagation();
    const save = nd => A.patch('issues', i.id, { summaryDue: nd });
    return h('div', { class: 'is-r' + (ok ? ' ok' : ''), 'data-k': k, onclick: open }, h('span', { class: 'is-n' }, String(i.no)),
      h('div', { class: 'is-t' }, h('button', { type: 'button', onclick: e => { e.stopPropagation(); open(); } }, i.name || '（未填名稱）'), editDot(k), [i.group || '', i.pages ? '報告 ' + i.pages[0] + '–' + i.pages[1] + ' 頁' : '', dis ? '討論過 ' + dis + ' 次' : ''].filter(Boolean).map(x => [' ', h('small', null, x)]), n ? [' ', h('button', { class: 'tx', type: 'button', title: '到草案修訂只看這個議題影響的條文', onclick: e => { e.stopPropagation(); A.planGoIssue(i.no); } }, '影響條文 ' + n + ' 處')] : ''),
      h('span', { onclick: stop }, w ? A.sel(i.reader || '', A.peopleOpts('未分配'), x => { A.fx.mark(k); A.patch('issues', i.id, { reader: x }); }, { sm: true, id: 'ir-' + i.id }) : A.pname(i.reader) || '未分配'),
      h('span', { onclick: stop }, w ? A.sel(st, ISTATUS, x => { A.fx.mark(k); A.patch('issues', i.id, { status: x }); }, { sm: true, id: 'is-' + i.id }) : stTag(st)),
      ok ? h('span', { class: 'is-d' }) : dueBtn(i.summaryDue, save, false, '摘要期限')); };
  const list = h('section', { class: 'bz isl' }, h('div', { class: 'tdo-h' }, h('h2', null, '24 項重要議題'), segBar([['no', '依編號'], ['rd', '依導讀人'], ['st', '依進度']], by, k => { S.issBy = k; try { localStorage.setItem('gt-iby', k); } catch (_) {} }, '排列方式'), h('div', { class: 'r pg' }, '導讀完成', h('b', { 'data-nk': 'read' }, String(dn)), h('i', null, ' / ' + cks.length))));
  const g = by === 'rd' ? S.people.map(x => [x.name, cks.filter(i => i.reader === x.id)]).concat([['未分配', cks.filter(i => !A.person(i.reader))]]) : by === 'st' ? ISTATUS.map(x => [x, cks.filter(i => (i.status || '未開始') === x)]) : [['', cks]];
  g.forEach(([t, xs]) => { if (!xs.length) return; if (t) list.append(h('div', { class: 'tdo-g' }, t, h('small', null, xs.length + ' 題' + (by === 'rd' ? '，完成 ' + xs.filter(i => DONE_ST.includes(i.status)).length : '')))); xs.forEach(i => list.append(row(i))); });
  frag.append(list);
};
/* ---------- 導讀時間軸：每場導讀的重點條列（存在 meetings/{id}.keys） ----------
   重點 { id, kind: dec 決議｜mem 要記住｜find 重要發現｜open 待釐清, text 一句話, detail 細節, issues [議題編號],
          待釐清另有 done 已解決、doneAt 日期、doneNote 怎麼解決、doneBy } */
const KP_KINDS = [['dec', '決議'], ['mem', '要記住'], ['find', '重要發現'], ['open', '待釐清']];
const kpName = k => (KP_KINDS.find(x => x[0] === k) || [k, '重點'])[1];
const kpMeets = () => S.meetings.filter(m => (m.keys || []).length || (m.type === 'reading' && (held(m) || (m.date && m.date <= today())))).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
A.keyPoints = () => { const out = []; S.meetings.forEach(m => (m.keys || []).forEach((k, i) => { if (k && k.text) out.push({ m, k, i }); })); return out; };
const kpSave = (m, keys) => A.patch('meetings', m.id, { keys });
const kpPatch = (m, i, p) => { const cur = A.byId('meetings', m.id) || m; const keys = (cur.keys || []).map(x => Object.assign({}, x)); if (!keys[i]) return; Object.assign(keys[i], p); return kpSave(cur, keys); };
// 待釐清：標為已解決（可寫怎麼解決）或改回未解決
function kpResolve(m, i) {
  const cur = A.byId('meetings', m.id) || m; const k = (cur.keys || [])[i]; if (!k || !S.canWrite) return;
  if (k.done) { A.confirm('改回未解決？', k.text, '改回未解決', () => kpPatch(cur, i, { done: false, doneAt: '', doneNote: '', doneBy: null })); return; }
  const note = h('textarea', { class: 'in', id: 'kp-done-note', rows: 3, placeholder: '怎麼解決、在哪一場確認的，例如：11/6 第二次導讀確認改由手冊規定（可不填）' });
  A.sheet('標為已解決', k.text, A.field('解決說明', note, true), close => [btn('取消', close, 'sm'), btn('標為已解決', () => { close(); kpPatch(cur, i, { done: true, doneAt: today(), doneNote: note.value.trim(), doneBy: S.myUid || null }); }, 'sm solid')]); note.focus({ preventScroll: true });
}
A.kpResolve = kpResolve;
const kpDoneNote = k => k.kind === 'open' && k.done ? h('small', { class: 'kp-dn' }, '已解決' + (k.doneAt ? '（' + A.md(k.doneAt) + '）' : '') + (k.doneNote ? '：' + k.doneNote : '')) : '';
const kpCard = (m, k, i, opts) => {
  opts = opts || {};
  const key = m.id + ':' + (k.id || i); const open = S.kpOpen === key;
  const body = h('div', { class: 'kp-x' }, k.detail ? h('p', null, k.detail) : h('p', { class: 'muted' }, '沒有補充細節。'),
    h('div', { class: 'kp-act' }, h('button', { class: 'btn sm', type: 'button', onclick: e => { e.stopPropagation(); A.openDrawer('meeting', m.id); } }, '看會議紀錄'),
      (k.issues || []).map(n => { const is = S.issues.find(x => Number(x.no) === Number(n)); return is ? h('button', { class: 'btn sm', type: 'button', onclick: e => { e.stopPropagation(); A.openDrawer('issue', is.id); } }, '議題 ' + n + ' 導讀內容') : ''; }),
      S.canWrite && k.kind === 'open' && !opts.ro ? h('button', { class: 'btn sm', type: 'button', onclick: e => { e.stopPropagation(); kpResolve(m, i); } }, k.done ? '改回未解決' : '標為已解決') : '',
      S.canWrite && !opts.ro ? h('button', { class: 'btn sm', type: 'button', onclick: e => { e.stopPropagation(); kpEdit(m, i); } }, '修改') : ''));
  const meta = [opts.date ? A.md(m.date) : '', (k.issues || []).length ? '議題 ' + k.issues.join('、') : ''].filter(Boolean).join('　');
  const lead = opts.check ? h('button', { class: 'chk' + (k.done ? ' on' : ''), type: 'button', 'aria-label': k.done ? '改回未解決' : '標為已解決', title: k.done ? '改回未解決' : '標為已解決', onclick: e => { e.stopPropagation(); kpResolve(m, i); } }) : null;
  const el = h('div', { class: 'kpr k-' + (k.kind || 'find') + (opts.noPill ? ' np' : '') + (lead ? ' ck' : '') + (k.kind === 'open' && k.done ? ' done' : '') + (open ? ' on' : ''), 'data-k': opts.inline ? null : (opts.check ? 'kq:' : 'kp:') + key, role: 'button', tabindex: 0, 'aria-expanded': String(open),
    onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.click(); } } },
    h('div', { class: 'kpr-h' }, lead || '', opts.noPill ? '' : h('span', { class: 'kp-l' }, kpName(k.kind)), h('span', { class: 'kp-t' }, h('span', { class: 'kp-tt' }, k.text), kpDoneNote(k)), meta ? h('span', { class: 'kp-i' }, meta) : h('span')), open ? body : '');
  // 抽屜裡不整頁重畫，直接在這一行展開／收合
  el.addEventListener('click', () => { if (opts.inline) { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-expanded', String(on)); const x = el.querySelector('.kp-x'); if (on && !x) el.append(body); else if (!on && x) x.remove(); return; }
    S.kpOpen = open ? '' : key; A.render(); if (!open) A.fx.unfold(document.querySelector('#view .kpr.on .kp-x')); });
  return el;
};
function kpEdit(m, idx) {
  const cur = A.byId('meetings', m.id) || m;
  const keys = (cur.keys || []).map(x => Object.assign({}, x)); const isNew = idx == null;
  const k = isNew ? { id: A.newId(), kind: 'find', text: '', detail: '', issues: (cur.issues || []).length === 1 ? [Number(cur.issues[0])] : [] } : keys[idx];
  if (!k) return;
  let kind = k.kind || 'find'; let iss = (k.issues || []).map(Number);
  const seg = h('div', { class: 'seg' }); const drawSeg = () => seg.replaceChildren(...KP_KINDS.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(kind === v), onclick: () => { kind = v; drawSeg(); } }, t))); drawSeg();
  const txt = h('input', { class: 'in', id: 'kp-text', placeholder: '一句話寫重點，例如：劃設圖資以國土計畫發布當年為準' }); txt.value = k.text || '';
  const cnt = h('small', { class: 'muted' }); const upc = () => { cnt.textContent = txt.value.length + ' 字' + (txt.value.length > 40 ? '，建議 40 字內，細節寫在下面' : ''); }; txt.addEventListener('input', upc); upc();
  const det = h('textarea', { class: 'in', id: 'kp-detail', placeholder: '細節、出處、頁碼（點開那一行才會看到）', rows: 4 }); det.value = k.detail || '';
  const chips = h('div', { class: 'chips-in' }); const drawChips = () => { chips.replaceChildren(); for (let n = 1; n <= 24; n++) { const on = iss.includes(n); chips.append(h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { iss = on ? iss.filter(x => x !== n) : iss.concat(n).sort((a, b) => a - b); drawChips(); } }, n)); } }; drawChips();
  A.sheet(isNew ? '新增重點' : '修改重點', cur.title || '會議', [A.field('類型', seg, true), A.field('重點', h('div', null, txt, cnt), true), A.field('細節', det, true), A.field('相關議題', chips, true)], close => {
    const save = () => { const t = txt.value.trim(); if (!t) { txt.focus(); return; } const rec = Object.assign({}, k, { kind, text: t, detail: det.value.trim(), issues: iss }); if (isNew) keys.push(rec); else keys[idx] = rec; close(); kpSave(cur, keys); };
    return [isNew ? '' : btn('刪除', () => A.confirm('刪除這條重點？', cut(k.text, 30), '刪除', () => { close(); keys.splice(idx, 1); kpSave(cur, keys); }, true), 'sm danger'), h('span', { class: 'sp' }), btn('取消', close, 'sm'), btn('儲存', save, 'sm solid')]; });
  txt.focus({ preventScroll: true });
}
A.kpEdit = kpEdit;
// 頁面最上方：所有導讀的待釐清，未解決在前，已解決可展開
function openTracker(okI) {
  const all = A.keyPoints().filter(x => x.k.kind === 'open' && okI(x));
  if (!all.length) return null;
  const byDate = (a, b) => ((a.m.date || '') < (b.m.date || '') ? 1 : (a.m.date || '') > (b.m.date || '') ? -1 : a.i - b.i);
  const todo = all.filter(x => !x.k.done).sort(byDate), done = all.filter(x => x.k.done).sort((a, b) => ((a.k.doneAt || '') < (b.k.doneAt || '') ? 1 : -1));
  const showDone = !!S.kpShowDone;
  const head = h('div', { class: 'kp-tr-h' }, h('span', { class: 'kp-tr-n' }, String(todo.length)), h('span', null, '項還沒解決'), h('small', { class: 'muted' }, '共 ' + all.length + ' 項'));
  return card(chead('待釐清', '', head),
    h('div', null,
      todo.length ? h('div', { class: 'kp-list' }, todo.map(x => kpCard(x.m, x.k, x.i, { noPill: true, check: true, date: true }))) : h('p', { class: 'muted', style: 'margin:0' }, '都解決了。'),
      done.length ? h('button', { class: 'kp-more', type: 'button', 'aria-expanded': String(showDone), onclick: () => { S.kpShowDone = !showDone; A.render(); } }, (showDone ? '收起' : '顯示') + '已解決 ' + done.length + ' 項') : '',
      showDone && done.length ? h('div', { class: 'kp-list' }, done.map(x => kpCard(x.m, x.k, x.i, { noPill: true, check: true, date: true }))) : ''));
}
function keyTimeline(frag) {
  const all = A.keyPoints(); const kf = S.kpKind || ''; const ifl = S.kpIssue || '';
  const okI = x => !ifl || (x.k.issues || []).map(Number).includes(Number(ifl));
  const hit = x => (!kf || x.k.kind === kf) && okI(x);
  const cnt = k => all.filter(x => x.k.kind === k && okI(x)).length;
  const kseg = h('div', { class: 'seg', role: 'group', 'aria-label': '重點類型' }, [['', '全部'], ...KP_KINDS].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(kf === k), onclick: () => { S.kpKind = k; A.render(); } }, t, k ? h('span', { class: 'kp-n' }, ' ' + cnt(k)) : '')));
  const used = [...new Set(all.flatMap(x => (x.k.issues || []).map(Number)))].sort((a, b) => a - b);
  const iname = n => { const i = S.issues.find(x => Number(x.no) === n); return i && i.name ? '　' + (i.name.length > 14 ? i.name.slice(0, 14) + '…' : i.name) : ''; };
  const isel = h('select', { class: 'in sm', id: 'kp-issue', 'aria-label': '只看某個議題', style: 'width:auto;max-width:100%', onchange: e => { S.kpIssue = e.target.value; A.render(); } },
    [['', '全部議題'], ...used.map(n => [String(n), '議題 ' + n + iname(n)])].map(([v, t]) => h('option', { value: v }, t)));
  isel.value = String(ifl);
  frag.append(h('div', { class: 'toolbar' }, kseg, isel));
  const ms = kpMeets();
  if (!ms.length) { frag.append(emptyBox('還沒有導讀紀錄', '類型選「議題導讀」的會議開完後，就會照日期列在這裡；每場可以整理幾條重點。')); return; }
  if (!kf || kf === 'open') { const tr = openTracker(okI); if (tr) frag.append(tr); }
  const line = h('div', { class: 'kp-line' }); let shown = 0;
  ms.forEach(m => {
    const ks = (m.keys || []).map((k, i) => ({ m, k, i })).filter(x => x.k && x.k.text && hit(x));
    if ((kf || ifl) && !ks.length) return; shown++;
    // 同一場依類型分組：類型標題只出現一次，底下列句子
    const groups = KP_KINDS.map(([kd, nm]) => [kd, nm, ks.filter(x => (x.k.kind || 'find') === kd)]).filter(g => g[2].length);
    line.append(h('section', { class: 'kp-node' },
      h('div', { class: 'kp-date' }, h('b', null, A.md(m.date)), h('small', null, m.date ? (A.parse(m.date).getFullYear() - 1911) + ' 年，週' + A.wd(m.date) : '未定日期')),
      h('div', { class: 'kp-body' }, h('div', { class: 'kp-mh', 'data-k': 'meeting:' + m.id }, h('button', { type: 'button', class: 'kp-title', onclick: () => A.openDrawer('meeting', m.id) }, m.title || '導讀會議'),
        S.canWrite ? h('button', { class: 'btn sm', type: 'button', onclick: () => kpEdit(m) }, '新增重點') : ''),
        groups.length ? h('div', { class: 'kp-gs' }, groups.map(([kd, nm, xs]) => h('div', { class: 'kp-g' },
          h('div', { class: 'kp-gh k-' + kd }, h('span', { class: 'kp-l' }, nm), h('span', { class: 'kp-gn' }, xs.length + ' 項' + (kd === 'open' && xs.some(x => x.k.done) ? '，已解決 ' + xs.filter(x => x.k.done).length : ''))),
          h('div', { class: 'kp-list' }, xs.map(x => kpCard(m, x.k, x.i, { noPill: true })))))) : h('p', { class: 'muted', style: 'margin:6px 0 0' }, '這場還沒整理重點。'))));
  });
  if (!shown) line.append(h('p', { class: 'muted' }, '沒有符合篩選的重點。'));
  frag.append(card(chead('各場導讀'), line));
}
// 議題抽屜用：這個議題歷次導讀的重點
A.issueKeyCards = function (no) {
  const ks = A.keyPoints().filter(x => (x.k.issues || []).map(Number).includes(Number(no))).sort((a, b) => ((a.m.date || '') < (b.m.date || '') ? 1 : -1));
  if (!ks.length) return null;
  return h('div', { class: 'kp-list' }, ks.map(x => kpCard(x.m, x.k, x.i, { date: true, ro: true, inline: true })));
};
/* ---------- 署方議題：國土署提出、不屬成大議題案的議題，以及與國土署的往來紀錄 ----------
   存在 issues/{id}：ag { state 處理狀態, stance 我方意見 }、talks [{ id, date, dir in 署方提出｜out 我方回覆｜meet 會議討論, via 管道, text, meeting }] */
const AG_STATES = [['wait', '待我方回應', 't-warn'], ['study', '我方研議中', 't-blue'], ['sent', '已回覆署方', 't-teal'], ['done', '已定案', 't-good']];
const AG_DIRS = [['in', '署方提出'], ['out', '我方回覆'], ['meet', '會議討論']];
const AG_VIA = ['會議', '公文', 'Email', '電話', 'LINE', '其他'];
const agIssues = () => S.issues.filter(i => !isCK(i)).sort((a, b) => a.no - b.no);
A.agIssues = agIssues;
const agState = i => (AG_STATES.find(x => x[0] === ((i.ag || {}).state || 'wait')) || AG_STATES[0]);
const agTalks = i => [...(i.talks || [])].map((t, k) => ({ t, k })).sort((a, b) => ((a.t.date || '') < (b.t.date || '') ? 1 : (a.t.date || '') > (b.t.date || '') ? -1 : b.k - a.k));
const agSaveTalks = (i, talks) => A.patch('issues', i.id, { talks });
function agTalkEdit(i0, idx, host) {
  const i = A.byId('issues', i0.id) || i0; const talks = (i.talks || []).map(x => Object.assign({}, x)); const isNew = idx == null;
  const t = isNew ? { id: A.newId(), date: today(), dir: 'in', via: '會議', text: '', meeting: '' } : talks[idx]; if (!t) return;
  let dir = t.dir || 'in';
  const seg = h('div', { class: 'seg' }); const drawSeg = () => seg.replaceChildren(...AG_DIRS.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': String(dir === v), onclick: () => { dir = v; drawSeg(); } }, n))); drawSeg();
  const date = h('input', { class: 'in', type: 'date', id: 'ag-date' }); date.value = t.date || today();
  const via = h('select', { class: 'in', id: 'ag-via' }, AG_VIA.map(v => h('option', { value: v }, v))); via.value = t.via || '會議';
  const ms = [...S.meetings].filter(m => m.date).sort((a, b) => (a.date < b.date ? 1 : -1));
  const meet = h('select', { class: 'in', id: 'ag-meet' }, [h('option', { value: '' }, '（不連到會議）'), ...ms.map(m => h('option', { value: m.id }, A.roc(m.date) + '　' + (m.title || '會議')))]); meet.value = t.meeting || '';
  const txt = h('textarea', { class: 'in', id: 'ag-text', rows: 4, placeholder: '署方說了什麼、我們怎麼回，例如：署方希望目標年期維持 2050 年，請我方補充國際案例' }); txt.value = t.text || '';
  A.sheet(isNew ? '新增往來紀錄' : '修改往來紀錄', '議題 ' + i.no + '　' + (i.name || ''), [A.field('方向', seg, true), h('div', { class: 'fgrid' }, A.field('日期', date), A.field('管道', via)), A.field('相關會議', meet, true), A.field('內容', txt, true)], close => {
    const save = () => { const v = txt.value.trim(); if (!v) { txt.focus(); return; } const rec = Object.assign({}, t, { date: date.value || today(), dir, via: via.value, meeting: meet.value, text: v }); if (isNew) talks.push(rec); else talks[idx] = rec; close(); agSaveTalks(i, talks); };
    return [isNew ? '' : btn('刪除', () => A.confirm('刪除這筆往來紀錄？', cut(t.text, 30), '刪除', () => { close(); talks.splice(idx, 1); agSaveTalks(i, talks); }, true), 'sm danger'), h('span', { class: 'sp' }), btn('取消', close, 'sm'), btn('儲存', save, 'sm solid')]; }, host);
  txt.focus({ preventScroll: true });
}
A.agTalkEdit = agTalkEdit;
// 往來紀錄時間軸（新的在上）
function agTalkList(i, opts) {
  const ts = agTalks(i);
  if (!ts.length) return h('p', { class: 'muted', style: 'margin:4px 0 0' }, '還沒有往來紀錄。');
  const lim = opts && opts.limit && !S['agAll_' + i.id] ? opts.limit : 0;
  const shown = lim ? ts.slice(0, lim) : ts;
  const list = h('div', { class: 'ag-tl' }, shown.map(({ t, k }) => {
    const m = t.meeting ? A.byId('meetings', t.meeting) : null;
    return h('div', { class: 'ag-t d-' + (t.dir || 'in') + (S.canWrite ? ' ed' : ''), role: S.canWrite ? 'button' : null, tabindex: S.canWrite ? 0 : null, title: S.canWrite ? '點一下修改' : null,
      onclick: () => { if (S.canWrite) agTalkEdit(i, k); }, onkeydown: e => { if (S.canWrite && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); agTalkEdit(i, k); } } },
      h('div', { class: 'ag-d' }, h('b', null, A.md(t.date)), h('small', null, t.date ? String(A.parse(t.date).getFullYear() - 1911) : '')),
      h('div', { class: 'ag-c' }, h('div', { class: 'ag-m' }, h('span', { class: 'ag-dir' }, (AG_DIRS.find(x => x[0] === t.dir) || AG_DIRS[0])[1]), t.via ? h('span', { class: 'muted' }, t.via) : '',
        m ? h('button', { type: 'button', class: 'ag-mt', onclick: e => { e.stopPropagation(); A.openDrawer('meeting', m.id); } }, m.title || '會議') : ''),
        h('p', null, t.text)));
  }));
  const more = lim && ts.length > lim ? h('button', { class: 'kp-more', type: 'button', onclick: () => { S['agAll_' + i.id] = true; A.render(); } }, '顯示全部 ' + ts.length + ' 筆') : '';
  return h('div', null, list, more);
}
A.agTalkList = agTalkList;
const agStateSel = i => S.canWrite ? A.sel((i.ag || {}).state || 'wait', AG_STATES.map(x => [x[0], x[1]]), v => A.patch('issues', i.id, { ag: Object.assign({}, i.ag || {}, { state: v }) }), { sm: true, id: 'ag-st-' + i.id })
  : h('span', { class: 'tag ' + agState(i)[2] }, agState(i)[1]);
function agencyBody(frag) {
  const xs = agIssues(), w = S.canWrite;
  if (!xs.length) { frag.append(emptyBox('還沒有署方議題', '國土署提出新的議題時，記在這裡，並寫下每次往來。', w ? btn('新增署方議題', agNew) : null)); return; }
  const cnt = k => xs.filter(i => ((i.ag || {}).state || 'wait') === k).length;
  frag.append(h('section', { class: 'bz ag-sum' }, AG_STATES.map(([k, n]) => h('div', null, h('span', null, n), h('b', null, String(cnt(k)))))));
  xs.forEach(i => { const stance = (i.ag || {}).stance || '', set = v => A.patch('issues', i.id, { ag: Object.assign({}, i.ag || {}, { stance: v }) });
    frag.append(h('section', { class: 'bz' }, h('div', { class: 'ag-h', 'data-k': 'issue:' + i.id }, h('div', { class: 'ag-ti' }, h('span', { class: 'ag-no' }, i.no), h('div', null, h('h2', null, i.name || '（未填名稱）', editDot('issue:' + i.id)), i.chapter ? h('small', { class: 'muted' }, i.chapter) : '')), h('div', { class: 'ag-r' }, agStateSel(i), btn('打開', () => A.openDrawer('issue', i.id), 'sm'))),
      h('div', { class: 'ag-2' }, h('div', { class: 'ag-st' }, h('h4', null, '我方意見'), w ? A.inp(stance, set, { multi: true, ph: '我們目前的看法或處理方向，例如：建議維持 2050 年，另於手冊說明分期檢討', id: 'ag-stance-' + i.id }) : h('p', null, stance || '（尚未填寫）')),
        h('div', { class: 'ag-st' }, h('h4', null, '往來紀錄', h('small', null, (i.talks || []).length + ' 筆')), agTalkList(i, { limit: 4 }), w ? h('p', { style: 'margin-top:10px' }, tx('新增往來紀錄', e => agTalkEdit(i, null, e.currentTarget.parentNode))) : ''))));
  });
}
A.goAgency = () => { S.issView = 'agency'; try { localStorage.setItem('gt-iv', 'agency'); } catch (_) {} A.go('issues'); };
function agNew() {
  const next = Math.max(100, ...S.issues.map(i => Number(i.no) || 0)) + 1;
  A.prompt('新增署方議題', '議題名稱', async v => { const id = A.newId(); if (await A.put('issues', id, { no: next, name: v, group: '署方待確認', chapter: '', status: '未開始', reader: '', notes: {}, ag: { state: 'wait', stance: '' }, talks: [], createdAt: new Date().toISOString() })) A.openDrawer('issue', id); });
}
// 成大議題案（總結報告第二章）24 項議題的正式名稱；資料庫裡還沒填名稱的會自動補上
const ISSUE_NAMES = { 1: '國土計畫制度下之使用地類別編定用途', 2: '農業發展地區之土地使用及變更影響', 3: '原住民族土地使用及居住問題', 4: '既有合法土地使用權益保障情形', 5: '土地使用違規查處及檢舉獎勵制度', 6: '國土計畫法罰則執行原則', 7: '國土計畫法申請土地使用方式及與區域計畫法制度之銜接', 8: '海洋資源地區土地使用制度', 9: '確認後續全國國土計畫之國土永續發展目標', 10: '強化全國國土計畫對於直轄市、縣（市）國土計畫之銜接及指導性', 11: '城鄉發展及成長管理計畫之調整方式', 12: '宜維護農地管理策略', 13: '未來發展地區指認原則調整方式', 14: '強化國土功能分區劃設條件、土地使用指導事項與計畫引導間之關聯性及操作方式（含離島地區）', 15: '補充國土功能分區圖公告後，國土保育地區及其分類之檢討調整條件', 16: '補充國土功能分區圖公告後，農業發展地區及其分類之檢討調整條件', 17: '補充國土功能分區圖公告後，城鄉發展地區及其分類之檢討調整條件（含依原獎勵投資條例或原山坡地開發建築管理辦法同意（或許可）案件回歸按目的事業法令管制及其國土功能分區分類檢討調整）', 18: '補充漲價歸公之土地開發衡平機制', 19: '強化目的事業主管機關推動國土復育促進地區策略', 20: '強化各級國土計畫對外溝通及共識形成之機制', 21: '強化全國國土計畫對於鄉村地區計畫之銜接及指導性', 22: '強化部門空間發展策略對土地使用之指導方式', 23: '配合專法調整氣候變遷減緩及調適策略', 24: '處理跨域議題（含都會地區與特定地區）' };
A.fillIssueNames = async function () {
  if (!S.canWrite || A._namesFilled) return; A._namesFilled = true;
  for (const i of S.issues) { const n = ISSUE_NAMES[Number(i.no)]; if (n && !i.name) await A.patch('issues', i.id, { name: n }); }
};
// 依議題數分配：同一工作小組的議題盡量給同一人；「其餘個別議題」拿來補足題數
function planReading(readers, tg) {
  const FILL = '其餘個別議題', gm = {};
  [...ckI()].sort((a, b) => a.no - b.no).forEach(i => { const g = i.group || FILL; (gm[g] = gm[g] || []).push(i); });
  const queue = Object.keys(gm).filter(g => g !== FILL).sort((a, b) => gm[a][0].no - gm[b][0].no).map(g => gm[g]);
  const filler = gm[FILL] || [], plan = {}, maxT = Math.max(1, ...readers.map(p => tg[p.id] || 0));
  readers.forEach(p => {
    let cap = tg[p.id] || 0;
    while (cap > 0 && (queue.length || filler.length)) {
      const head = queue[0];
      if (head && head.length <= cap) { head.forEach(i => { plan[i.id] = p.id; }); cap -= head.length; queue.shift(); continue; }
      if (head && (head.started || head.length > maxT || !filler.length)) { head.splice(0, cap).forEach(i => { plan[i.id] = p.id; }); head.started = true; cap = 0; continue; }
      const t = filler.splice(0, cap); t.forEach(i => { plan[i.id] = p.id; }); cap -= t.length;
    }
  });
  return plan;
}
A.planReading = planReading;

// 手動分配看板：每位導讀人一欄（另列「未分配」），把議題卡拖到誰的欄就分給誰；手機請用表格的下拉選
function allocBoard() {
  const readers = S.people.filter(p => Number(p.share) > 0), tg = A.readTargets(readers, ckI().length);
  const extra = S.people.filter(p => !(Number(p.share) > 0) && ckI().some(i => i.reader === p.id));
  const cols = readers.concat(extra).map(p => ({ id: p.id, p, name: p.name, target: tg[p.id] })).concat([{ id: '', name: '未分配' }]);
  const known = new Set(S.people.map(p => p.id));
  const board = h('div', { class: 'ab' });
  cols.forEach(c => {
    const items = ckI().filter(i => c.id ? i.reader === c.id : !i.reader || !known.has(i.reader)).sort((a, b) => a.no - b.no);
    const off = c.target != null && items.length !== c.target;
    const col = h('div', { class: 'ab-col' + (c.id ? '' : ' none'), 'data-rid': c.id },
      h('div', { class: 'ab-h' }, h('b', null, c.name), h('small', { class: off ? 'off' : null }, items.length + (c.target != null ? ' / ' + c.target : '') + ' 題')));
    items.forEach(i => {
      const gi = Math.max(0, GROUPS.indexOf(i.group));
      const cd = h('button', { class: 'ab-c g' + gi + (DONE_ST.includes(i.status) ? ' done' : ''), type: 'button', title: '議題 ' + i.no + (i.name ? '　' + i.name : '') + '\n' + (i.group || '') + '｜' + (i.status || '未開始') },
        h('b', null, String(i.no)), h('span', null, i.name || '（未填名稱）'));
      cd.addEventListener('click', () => { if (cd.dataset.dragged) { delete cd.dataset.dragged; return; } A.openDrawer('issue', i.id); });
      if (S.canWrite) pDrag(cd, '.ab .ab-col', colEl => { const rid = colEl.dataset.rid || ''; if (rid !== (i.reader || '')) { A.patch('issues', i.id, { reader: rid }); i.reader = rid; } });
      col.append(cd);
    });
    if (!items.length) col.append(h('div', { class: 'kb-empty' }, S.canWrite ? '把議題拖到這裡' : '沒有議題'));
    board.append(col);
  });
  return h('div', null, h('div', { class: 'ab-lg' }, GROUPS.map((g, k) => h('span', null, h('i', { class: 'g' + k }), g))), board);
}
// 通用的滑鼠拖曳：放到 colSel 的哪一欄就呼叫 onDrop(欄)
function pDrag(card, colSel, onDrop) {
  card.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const sx = e.clientX, sy = e.clientY; let ghost = null, over = null, ox = 0, oy = 0;
    const move = ev => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        const r = card.getBoundingClientRect(); ox = sx - r.left; oy = sy - r.top;
        ghost = card.cloneNode(true); ghost.classList.add('kc-ghost'); ghost.style.width = r.width + 'px'; document.body.append(ghost);
        card.classList.add('kc-src'); S.dragging = true; document.body.classList.add('kb-dragging');
      }
      ev.preventDefault();
      ghost.style.transform = 'translate(' + (ev.clientX - ox) + 'px,' + (ev.clientY - oy) + 'px)';
      const el = document.elementFromPoint(ev.clientX, ev.clientY), col = el && el.closest(colSel);
      if (col !== over) { if (over) over.classList.remove('over'); over = col; if (over) over.classList.add('over'); }
      if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) window.scrollBy(0, 14);
    };
    const end = ev => {
      const dragged = !!ghost, target = over;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (ghost) ghost.remove(); if (over) over.classList.remove('over'); card.classList.remove('kc-src'); document.body.classList.remove('kb-dragging'); S.dragging = false;
      if (!dragged) return;
      card.dataset.dragged = '1'; setTimeout(() => { delete card.dataset.dragged; }, 50);
      if (ev.type === 'pointerup' && target) onDrop(target);
      if (A.pendingRender) A.pendingRender = false;
      A.render();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
}
function autoAllocate() {
  // 依每個人目前負責的最小議題編號排順序，重新分配時盡量不洗牌
  const curMin = p => Math.min(999, ...ckI().filter(i => i.reader === p.id).map(i => Number(i.no)));
  const readers = S.people.filter(p => Number(p.share) > 0).map((p, k) => [p, k]).sort((x, y) => curMin(x[0]) - curMin(y[0]) || x[1] - y[1]).map(x => x[0]);
  if (!readers.length) { A.toast('請先到後台設定成員的導讀份額。'); return; }
  const tg = A.readTargets(readers, ckI().length);
  A.confirm('依議題數自動分配？', '把 ' + ckI().length + ' 個議題分給：' + readers.map(p => p.name + ' ' + tg[p.id] + ' 題').join('、') + '。同一工作小組的議題盡量給同一人；已經分配的會重新安排，之後可在議題裡個別調整。', '重新分配', async () => {
    const plan = planReading(readers, tg);
    for (const i of ckI()) if ((i.reader || '') !== (plan[i.id] || '')) await A.patch('issues', i.id, { reader: plan[i.id] || '' });
    A.toast('已依議題數重新分配導讀人。');
  });
}

/* ---------- 文件 ---------- */
S.docTab = 'letters';
const DTABS = [['letters', '公文收發'], ['reviews', '審查意見'], ['events', '大事紀'], ['contacts', '通訊錄'], ['files', '檔案']];
const tblBox = (heads, tb, cls) => h('section', { class: 'bz' }, h('div', { class: 'tbl mc' + (cls ? ' ' + cls : '') }, h('table', null, h('thead', null, h('tr', null, heads.map(x => h('th', null, x)))), tb)));
A.pages.docs = function (frag) {
  if (!DTABS.some(x => x[0] === S.docTab)) S.docTab = 'letters';
  const k = S.docTab, w = S.canWrite, td = today(), wait = S.ready ? { letters: S.letters.filter(l => l.status !== '已辦結').length, reviews: S.reviews.filter(r => r.status !== '已回應').length } : {};
  const act = { letters: w ? btn('新增公文', A.newLetter) : '', reviews: [REPORTS.filter(rp => S.reviews.some(r => (r.report || '工作計畫書') === rp)).map(rp => btn('下載' + rp + '回應表', () => A.reviewDoc(rp))), w && S.reviews.length ? btn('匯入審查意見', () => A.importReviews()) : '', w ? btn('新增審查意見', A.newReview) : ''],
    events: [(S.events || []).length ? btn('匯出 Word', A.eventsDoc) : '', w && !S.eventsErr ? btn('新增大事', () => A.addEvent({ date: td, title: '', detail: '', src: { kind: 'manual' } }, true)) : ''], contacts: w && !S.contactsErr ? btn('新增聯絡人', A.newContact) : '', files: '' }[k];
  frag.append(pageHead('文件', tabBar(DTABS.map(([a, t]) => [a, t, wait[a]]), k, x => { S.docTab = x; }), act));
  if (!readyGate(frag)) return;
  if (k === 'events') { eventsTab(frag); return; }
  if (k === 'letters') {
    if (!S.letters.length) { frag.append(emptyBox('還沒有公文', '收文、發文都可以記在這裡；填了辦理期限，就會排進總覽的「要處理」。', w ? btn('新增公文', A.newLetter) : null)); return; }
    const tb = h('tbody'), dn = l => l.status === '已辦結'; [...S.letters].sort((a, b) => dn(a) - dn(b) || ((a.date || '') < (b.date || '') ? 1 : -1)).forEach(l => tb.append(h('tr', { class: 'click', 'data-k': 'letter:' + l.id, onclick: () => A.openDrawer('letter', l.id) },
      h('td', { class: 'num', style: 'width:104px' }, A.roc(l.date)), h('td', { style: 'width:64px' }, l.kind || '收文'), h('td', { class: 'mm' }, h('b', { class: 'n5' }, l.subject || '（未填主旨）'), editDot('letter:' + l.id), l.no ? h('small', { class: 'deps num' }, l.no) : ''),
      h('td', { class: 'num' }, l.due ? A.mdw(l.due) : ''), h('td', null, A.pname(l.owner)), h('td', null, dn(l) ? stTag('已辦結') : l.due && l.due < td ? h('span', { class: 'tag t-bad' }, lateTxt(l.due)) : stTag(l.status || '待辦')))));
    frag.append(tblBox(['日期', '類別', '主旨與文號', '辦理期限', '承辦', '狀態'], tb));
  } else if (k === 'reviews') {
    if (!S.reviews.length) { frag.append(emptyBox('還沒有審查意見', '各次報告審查的委員意見逐條記在這裡，寫回應與修正頁次。國土署來文的意見可以整份匯入，系統會拆成一條一條。', w ? btn('匯入審查意見', () => A.importReviews()) : null)); return; }
    const tb = h('tbody'); REPORTS.forEach(rp => { const rs = reviewsOf(rp); if (!rs.length) return;
      tb.append(h('tr', { class: 'grp' }, h('td', { colspan: 5 }, rp + '　已回應 ' + rs.filter(r => r.status === '已回應').length + ' / ' + rs.length)));
      rs.forEach(r => tb.append(h('tr', { class: 'click', 'data-k': 'review:' + r.id, onclick: () => A.openDrawer('review', r.id) }, h('td', { class: 'muted' }, r.who || ''), h('td', { class: 'mm' }, cut(r.opinion, 80) || '（未填意見）'), h('td', { class: 'num muted' }, r.pages || ''),
        w ? h('td', { style: 'width:128px', onclick: e => e.stopPropagation() }, A.sel(r.owner || '', A.peopleOpts('未指派'), v => A.patch('reviews', r.id, { owner: v }), { sm: true, id: 'ro-' + r.id })) : h('td', null, A.pname(r.owner)), h('td', null, stTag(r.status || '未回應'))))); });
    frag.append(tblBox(['委員或單位', '意見', '修正頁次', '負責', '狀態'], tb));
  } else if (k === 'contacts') {
    const cs = S.contacts || [];
    if (S.contactsErr) { frag.append(emptyBox('通訊錄還不能使用', '請管理者到 Firebase 更新 Firestore 安全規則（加入 contacts），再重新整理。')); return; }
    if (!cs.length) { frag.append(emptyBox('還沒有聯絡人', '專家學者、機關窗口都可以記在這裡；會議可以直接選出席者，簽到表和開會通知單會自動帶入。', w ? btn('新增聯絡人', A.newContact) : null)); return; }
    const nAtt = id => S.meetings.filter(m => (m.attendees || []).includes(id)).length, tb = h('tbody');
    CKINDS.concat([...new Set(cs.map(c => c.kind || '其他'))].filter(x => !CKINDS.includes(x))).forEach(g => { const rows = cs.filter(c => (c.kind || '其他') === g).sort((a, b) => ((a.org || '') + (a.name || '') < (b.org || '') + (b.name || '') ? -1 : 1)); if (!rows.length) return;
      tb.append(h('tr', { class: 'grp' }, h('td', { colspan: 5 }, g + '　' + rows.length)));
      rows.forEach(c => { const n = nAtt(c.id); tb.append(h('tr', { class: 'click', 'data-k': 'contact:' + c.id, onclick: () => A.openDrawer('contact', c.id) }, h('td', { class: 'mm1' }, h('b', { class: 'n5' }, c.name || '（未填姓名）'), h('small', { class: 'deps' }, c.title || '')), h('td', null, c.org || ''), h('td', { class: 'num' }, c.phone || ''), h('td', { class: 'num' }, c.email || ''), h('td', { class: 'num' }, n ? '出席 ' + n + ' 場' : ''))); }); });
    frag.append(tblBox(['姓名與職稱', '單位', '電話', 'Email', ''], tb));
  } else {
    const all = []; S.meetings.forEach(m => { const x = [...((m.minutes || {}).files || []).map(f => [f]), ...((m.minutes || {}).paths || []).map(q => [null, q])]; if (x.length) all.push([m, x]); });
    if (!all.length) { frag.append(emptyBox('還沒有檔案', '在會議裡上傳的紀錄與附件會集中列在這裡。')); return; }
    all.sort((a, b) => ((a[0].date || '') < (b[0].date || '') ? 1 : -1)); frag.append(h('section', { class: 'bz' }, all.map(([m, xs]) => h('div', { class: 'flg', 'data-k': 'meeting:' + m.id }, h('span', { class: 'tdo-d' }, m.date ? A.roc(m.date) : ''), h('h3', null, m.title || '會議'), tx('打開會議', () => A.openDrawer('meeting', m.id)), h('div', { class: 'files' }, xs.map(([f, q]) => h('div', { class: 'file' }, f ? h('a', { href: f.url || '/_blob/' + f.id, target: '_blank', rel: 'noopener' }, f.name || '檔案') : [h('span', { class: 'mv-path', title: q }, q), h('span', { class: 'sp' }), tx('複製路徑', () => A.copyText(q).then(ok => ok && A.toast('已複製路徑。')))])))))));
  }
};
A.newLetter = async function () { const id = A.newId(); if (await A.put('letters', id, { kind: '收文', date: today(), no: '', subject: '', due: '', owner: A.meId(), status: '待辦', note: '' })) A.openDrawer('letter', id); };
A.newReview = async function () { const id = A.newId(), rp = curReport(); if (await A.put('reviews', id, { report: rp, who: '', opinion: '', response: '', pages: '', owner: A.meId(), status: '未回應', seq: Math.max(0, ...reviewsOf(rp).map(r => Number(r.seq) || 0)) + 1 })) A.openDrawer('review', id); };

/* ---------- 後台 ---------- */
/* 每一段都可以收起來；只有管理者改得動的欄位，其他人看到的是唯讀 */
S.adm = { project: true };
A.admSec = function (k, title, sub, ...kids) {
  const d = h('details', { class: 'adm', open: S.adm[k] ? true : null }, h('summary', { 'data-f': 'adm-' + k }, h('b', null, title), h('small', null, sub || '')), h('div', { class: 'adm-b' }, kids));
  d.addEventListener('toggle', () => { if (!!S.adm[k] !== d.open && d.open) A.fx.unfold(d.lastElementChild); S.adm[k] = d.open; }); return d;
};
const I_X = '<path d="M6 6l12 12M18 6L6 18"/>', xBtn = (lab, fn) => h('button', { class: 'ib', type: 'button', 'aria-label': lab, title: lab, onclick: fn }, ic(I_X));
A.pages.admin = function (frag) {
  frag.append(pageHead('後台', S.isAdmin || !S.ready ? '' : h('p', null, '只有管理者可以修改，你目前是檢視。')));
  if (!readyGate(frag)) return;
  const ro = !S.isAdmin, w = S.canWrite, P = S.project || {}, box = h('div', { class: 'adm-l' }), add = (...a) => box.append(A.admSec(...a)); frag.append(box);
  // 專案設定：起算日決定所有交件日期
  const dl = A.deliverables().map(x => Object.assign({}, x)), dt = h('tbody');
  dl.forEach((d, i) => { const up = (k, v) => { dl[i][k] = v; PROJ({ deliverables: dl }); };
    dt.append(h('tr', null, h('td', { style: 'width:280px' }, A.inp(d.name, v => up('name', v), { sm: true, ro })), h('td', { style: 'width:110px' }, A.inp(d.day, v => up('day', v), { sm: true, type: 'number', ro })), h('td', { style: 'width:110px' }, A.inp(d.copies, v => up('copies', v), { sm: true, type: 'number', ro })),
      h('td', { style: 'width:110px' }, A.inp(d.pay, v => up('pay', v), { sm: true, type: 'number', ro })), h('td', { class: 'num', style: 'width:120px' }, A.roc(A.delivDue(d))),
      h('td', { style: 'width:130px' }, A.sel(A.delivStatus(d), ['未提送', '已提送', '已核定'], v => PROJ({ delivStatus: Object.assign({}, S.project.delivStatus, { [d.key]: v }) }), { sm: true, ro })))); });
  add('project', '專案設定', P.startDate ? A.roc(P.startDate) + ' 起算，' + A.totalDays() + ' 天' : '還沒填履約起算日',
    h('div', { class: 'fgrid adm-f' }, A.field('履約起算日', A.inp(P.startDate, v => PROJ({ startDate: v }), { type: 'date', ro, id: 'p-start' })), A.field('履約天數', A.inp(A.totalDays(), v => PROJ({ totalDays: v }), { type: 'number', ro, id: 'p-days' }))),
    h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, ['交付', '第幾天', '份數', '請款 %', '到期日', '狀態'].map(x => h('th', null, x)))), dt)));
  // 成員
  const pt = h('tbody');
  S.people.forEach(p => pt.append(h('tr', { class: 'adm-r' }, h('td', null, A.inp(p.name, v => A.patch('people', p.id, { name: v }), { sm: true })), h('td', null, A.inp(p.title, v => A.patch('people', p.id, { title: v }), { sm: true, ph: '職稱或分工' })),
    h('td', { style: 'width:34%' }, A.inp(p.email || '', v => A.patch('people', p.id, { email: v.trim().toLowerCase() }).then(() => { if (window.FB_SYNC_ACCESS) setTimeout(window.FB_SYNC_ACCESS, 400); }), { sm: true, ro, ph: 'Google 帳號 email' })),
    h('td', { style: 'width:110px' }, A.sel(String(p.share ?? 0), [['1', '整份'], ['0.5', '半份'], ['0', '不參與']], v => A.patch('people', p.id, { share: Number(v) }), { sm: true })),
    h('td', { style: 'width:60px' }, w ? tx('刪除', () => A.confirm('刪除成員「' + p.name + '」？', '已指派給這個人的工項會變成未指派。', '刪除', () => A.del('people', p.id), true), 'q') : ''))));
  add('people', '成員', S.people.length + ' 人，' + S.people.filter(p => Number(p.share) > 0).length + ' 人參與導讀', S.people.length ? h('div', { class: 'tbl' }, h('table', null, h('thead', null, h('tr', null, ['姓名', '職稱或分工', 'Google 帳號', '導讀份額', ''].map(x => h('th', null, x)))), pt)) : emptyBox('還沒有成員', '新增成員後，工項、決議、導讀都可以指派。'),
    w ? h('div', { class: 'toolbar adm-t' }, btn('新增成員', () => A.prompt('新增成員', '姓名', v => A.put('people', A.newId(), { name: v, title: '', share: 1 })), 'sm')) : '');
  // 會議類型與會前步驟
  const T = types().map(t => Object.assign({}, t, { steps: (t.steps || []).map(x => Object.assign({}, x)) })), saveT = () => A.putConfig('templates', { types: T });
  add('types', '會議類型與會前步驟', T.length + ' 類，應辦 ' + A.quotaTotal() + ' 場', T.length ? T.map((t, ti) => h('div', { class: 'ty' }, h('div', { class: 'ty-n adm-r' }, A.inp(t.name, v => { T[ti].name = v; saveT(); }, { sm: true, ro }), h('label', null, '應辦', A.inp(t.quota, v => { T[ti].quota = v; saveT(); }, { sm: true, type: 'number', ro }), '場'),
      ro ? '' : tx('新增步驟', () => { T[ti].steps.push({ id: A.newId(), name: '新步驟', offset: 1 }); T[ti].steps.sort((a, b) => b.offset - a.offset); saveT(); }), ro ? '' : tx('刪除類型', () => A.confirm('刪除會議類型「' + t.name + '」？', '已建立的這類會議會變成未分類。', '刪除', () => { T.splice(ti, 1); saveT(); }, true), 'q')),
    t.steps.length ? h('div', { class: 'ty-s' }, t.steps.map((x, si) => h('div', null, h('span', null, '開會前'), A.inp(x.offset, v => { T[ti].steps[si].offset = v; saveT(); }, { sm: true, type: 'number', ro }), h('span', null, '個工作天'), A.inp(x.name, v => { T[ti].steps[si].name = v; saveT(); }, { sm: true, ro, ph: '步驟名稱，例如：給陳總' }), ro ? '' : xBtn('刪除步驟', () => { T[ti].steps.splice(si, 1); saveT(); })))) : '')) : emptyBox('還沒有會議類型', ''),
    ro ? '' : h('div', { class: 'toolbar adm-t' }, btn('新增類型', () => A.prompt('新增會議類型', '例如：組內討論', v => { T.push({ id: A.newId(), name: v, quota: 0, steps: [] }); saveT(); }), 'sm')));
  // 假日：會前步驟往前推工作天時跳過
  const hol = ((S.calendar && S.calendar.holidays) || []).map(x => Object.assign({}, x)).sort((a, b) => (a.date < b.date ? -1 : 1)), saveH = () => A.putConfig('calendar', { holidays: hol }), ys = [...new Set(hol.map(x => x.date.slice(0, 4)).concat(today().slice(0, 4), String(Number(today().slice(0, 4)) + 1)))].sort();
  const nd = h('input', { class: 'in sm', type: 'date', id: 'hol-date' }), nn = h('input', { class: 'in sm', placeholder: '名稱，例如：國慶日', id: 'hol-name' });
  add('hol', '國定假日與補假', ys.map(y => (Number(y) - 1911) + ' 年 ' + hol.filter(x => x.date.startsWith(y)).length + ' 天').join('，'), h('p', { class: 'cap' }, '往前推會前步驟時會跳過這些日子，週末本來就不算工作天。請依行政院人事行政總處公告填。'),
    ys.map(y => { const xs = hol.filter(x => x.date.startsWith(y)); return h('div', { class: 'hol' }, h('b', null, (Number(y) - 1911) + ' 年'), h('div', null, xs.length ? xs.map(x => h('span', null, h('i', null, A.mdw(x.date)), x.name || '', ro ? '' : xBtn('刪除', () => { hol.splice(hol.indexOf(x), 1); saveH(); }))) : h('span', { class: 'muted' }, '還沒填'))); }),
    ro ? '' : h('div', { class: 'toolbar adm-t' }, nd, nn, btn('加入', () => { if (!nd.value) return; hol.push({ date: nd.value, name: nn.value.trim() }); saveH(); }, 'sm')));
  // 備份
  const backup = async () => {
    const out = {}; A.COLLS.forEach(c => { out[c] = (S[c] || []).map(d => Object.assign({}, d)); });
    try { out.minutes = await A.qAll('minutes'); } catch (_) {}
    out.config = ['project', 'templates', 'calendar', 'plan'].filter(k => S[k]).map(k => Object.assign({ id: k }, S[k]));
    const n = Object.values(out).reduce((a, v) => a + v.length, 0);
    if (!A.downloads) { A.toast('這個檢視無法下載檔案。'); return; }
    try { await A.downloads.save({ filename: '國土通檢_備份_' + today().replace(/-/g, '') + '.json', data: JSON.stringify(out, null, 1) }); try { localStorage.setItem('gt-backup', today()); } catch (_) {} A.toast('已下載備份，共 ' + n + ' 筆。'); A.render(); }
    catch (e) { if (!e || e.code !== 'declined') A.toast('下載失敗：' + ((e && e.message) || '')); }
  };
  let lastB = ''; try { lastB = localStorage.getItem('gt-backup') || ''; } catch (_) {}
  add('backup', '資料備份', lastB ? '這台電腦上次備份 ' + A.md(lastB) + (A.diff(today(), lastB) > 14 ? '，超過兩週了' : '') : '這台電腦還沒備份過', h('p', { class: 'cap', style: 'margin-top:0' }, '把工項、會議（含決議與紀錄各版全文）、議題、大事紀、公文、審查意見、通訊錄、契約事項、成員與設定存成一個 JSON 檔，建議每兩週存一次到公司伺服器。' + (window.FB_ADMIN ? '要還原時，由管理者在「匯入資料」選這個檔。' : '') + '上傳的 PDF 本身不在裡面。'),
    h('div', { class: 'toolbar adm-t' }, btn('下載完整備份', backup, 'sm')));
  if (window.FB_ADMIN) window.FB_ADMIN(box);
};

/* ---------- 抽屜內容 ---------- */
A.drawers = {};
// 左右兩欄；窄畫面自動變一欄。右邊沒東西時左欄不拉滿，一行字才不會太長
const xp2 = (l, r) => { const f = a => [].concat(a).filter(Boolean); return f(r).length ? h('div', { class: 'xp-2' }, h('div', null, f(l)), h('div', null, f(r))) : h('div', { class: 'xp-1' }, f(l)); };
const xsec = (t, sub, ...k) => h('div', { class: 'sec' }, h('h4', null, t, sub ? h('small', null, sub) : ''), ...k);
const xbtn = (lab, fn) => h('button', { class: 'ib', type: 'button', 'aria-label': lab, title: lab, onclick: fn }, ic(I_X));
const logLine = r => { const by = r.updatedBy ? A.profName(r.updatedBy) : ''; if (r.updatedBy) A.profiles([r.updatedBy]); return r.updatedAt ? h('div', { class: 'note-edit' }, '最後更新：' + (by ? by + '，' : '') + new Date(r.updatedAt).toLocaleString('zh-TW', { hour12: false })) : ''; };
const delBtn = (coll, id, what) => S.canWrite ? h('button', { class: 'btn sm danger', type: 'button', onclick: () => A.confirm('刪除這個' + what + '？', '刪除後無法復原。', '刪除', async () => { await A.del(coll, id); A.closeDrawer(true); }, true) }, '刪除') : '';
function ownersPicker(sel, onChange) {
  const box = h('div', { class: 'chips-in who' });
  S.people.forEach(p => { const on = sel.includes(p.id); box.append(h('button', { type: 'button', 'aria-pressed': String(on), disabled: !S.canWrite || null, onclick: () => onChange(on ? sel.filter(x => x !== p.id) : sel.concat(p.id)) }, p.name)); });
  if (!S.people.length) box.append(h('span', { class: 'muted' }, '先到後台新增成員'));
  return box;
}
/* 工項抽屜：草稿模式。改動先放在 S.drawer.draft，按「完成編輯」才一次寫入；「取消編輯」整份丟掉。
   日期欄位用鍵盤打到一半（值暫時無效）不會再寫進資料庫，共編的人也不會看到半成品。 */
A.drawers.task = function (id) {
  const t0 = A.byId('tasks', id); if (!t0) return null;
  const dr = S.drawer; if (!dr.draft || dr.draftId !== id) { dr.draft = {}; dr.draftId = id; }
  const cur = () => Object.assign({}, A.byId('tasks', id) || t0, dr.draft);
  const t = cur();
  const same = (a, b) => JSON.stringify(a == null ? '' : a) === JSON.stringify(b == null ? '' : b);
  const changed = () => { const base = A.byId('tasks', id) || t0; return Object.keys(dr.draft).filter(k => !same(dr.draft[k], base[k])); };
  const hint = () => { const el = document.querySelector('#view .xp .dwf-hint'); if (el) el.textContent = changed().length ? '有尚未儲存的修改' : ''; };
  // full 為真才整個抽屜重繪（按鈕類操作）；文字、日期、下拉這類在輸入中的欄位只局部更新，避免打字被打斷
  const up = (d, full) => {
    Object.assign(dr.draft, d); hint();
    if (full) { A.refreshDrawer(); return; }
    if (d.title !== undefined) { const hh = document.querySelector('#view .xp .xp-t'); if (hh) hh.textContent = d.title || '工項'; }
    if ('start' in d || 'due' in d || 'status' in d) { const old = document.querySelector('#view .xp .sec.deps'); if (old) old.replaceWith(depEditor(cur(), up)); }
  };
  const finish = async () => {
    const ks = changed(); if (!ks.length) { A.closeDrawer(true); return; }
    const now = cur(); if (now.start && now.due && now.start + ' ' + (now.startTime || '00:00') > now.due + ' ' + (now.dueTime || '23:59')) { A.toast(now.start > now.due ? '開始日晚於期限，請先修正日期。' : '開始時間晚於期限時間，請先修正。'); return; }
    const patch = {}; ks.forEach(k => { patch[k] = dr.draft[k]; });
    if (await A.patch('tasks', id, patch)) { dr.draft = {}; A.closeDrawer(true); }
  };
  const cancel = () => { dr.draft = {}; A.closeDrawer(true); };
  dr.guard = next => { if (!changed().length) return false; A.confirm('有尚未儲存的修改', '要放棄這些修改嗎？', '放棄修改', () => { dr.draft = {}; next ? next() : A.closeDrawer(true); }, true, '繼續編輯', document.querySelector('#view .xp .xp-f')); return true; };
  const src = t.source && t.source.meeting ? A.byId('meetings', t.source.meeting) : null;
  const ext = A.isExt(t), phase = ext ? A.inp(t.phase, v => up({ phase: v }), { id: 't-phase', ph: '例如：公開展覽' }) : null; if (phase) phase.setAttribute('list', 't-phases');
  const dtm = (k, k2, v, v2, i1, i2) => { const tm = A.inp(v2, x => up({ [k2]: x }), { type: 'time', id: i2 }); return h('div', { class: 'dtm' }, A.inp(v, x => up({ [k]: x }), { type: 'date', id: i1 }), v2 ? tm : ext || !S.canWrite ? '' : tx('加時間', e => { e.currentTarget.replaceWith(tm); tm.focus(); })); };
  const deps = ext && !(t.deps || []).length && !S.tasks.some(u => (u.deps || []).includes(id)) ? '' : depEditor(t, up);
  return { title: t.title || '工項', actions: delBtn('tasks', id, ext ? '期程' : '工項'), body: [xp2([
    A.field(ext ? '項目' : '工項', A.inp(t.title, v => up({ title: v }), { id: 't-title' })),
    ext ? A.field('階段', h('div', null, phase, h('datalist', { id: 't-phases' }, A.exPhases().map(p => h('option', { value: p.name }))))) : '',
    A.field('開始', dtm('start', 'startTime', t.start, t.startTime, 't-start', 't-start-tm')), A.field(ext ? '結束' : '期限', dtm('due', 'dueTime', t.due, t.dueTime, 't-due', 't-due-tm')),
    h('div', { class: 'fgrid' }, A.field('狀態', A.sel(t.status || '未開始', STATUS, v => up(stP(v)), { id: 't-st' })), A.field('分類', A.sel(ext ? A.EXT_CAT : t.cat || '其他', CATS.concat(A.EXT_CAT), v => up({ cat: v, ext: v === A.EXT_CAT }, true), { id: 't-cat' }))),
    ext && !(t.owners || []).length ? '' : A.field('負責人', ownersPicker(t.owners || [], v => up({ owners: v }, true)), true),
    A.field('關鍵', h('button', { class: 'chk' + (t.crit ? ' on' : ''), type: 'button', 'aria-label': '關鍵', title: '清單上會標出「關鍵」', disabled: !S.canWrite || null, onclick: () => up({ crit: !t.crit }, true) }))], [
    deps, ext ? '' : A.field('屬於會議', A.sel(t.meeting || '', [['', '（不屬於特定會議）'], ...S.meetings.slice().sort((a, b) => ((a.date || '9') < (b.date || '9') ? -1 : 1)).map(x => [x.id, (x.date ? A.md(x.date) + ' ' : '') + (x.title || '會議')])], v => up({ meeting: v }), { id: 't-meeting' })),
    A.field('備註', A.inp(t.note, v => up({ note: v }), { multi: true, id: 't-note' }), true),
    src ? A.field('來源', h('div', null, tx((src.title || '會議') + '決議', () => A.openDrawer('meeting', src.id)))) : '', logLine(t)])],
    foot: S.canWrite ? [h('span', { class: 'muted dwf-hint' }, changed().length ? '有尚未儲存的修改' : ''), btn('取消編輯', cancel, 'sm'), btn('完成編輯', finish, 'sm solid')] : null };
};
/* 會議內容分三段；還沒開的先看基本資料與會前步驟，開過的先看決議 */
const mSec = m => (S.drawer && S.drawer.kind === 'meeting' && S.drawer.id === m.id && S.drawer.sec) || (!held(m) && !((m.minutes || {}).decisions || []).length ? 'base' : ((m.minutes || {}).decisions || []).length ? 'dec' : 'min');
A.meetSec = (id, k) => { if (!S.drawer || S.drawer.kind !== 'meeting' || S.drawer.id !== id || S.drawer.sec === k) return; S.drawer.sec = k; A.refreshDrawer(); };
A.drawers.meeting = function (id) {
  const m = A.byId('meetings', id); if (!m) return null;
  const up = d => A.patch('meetings', id, d); const mi = Object.assign({ summary: '', decisions: [], files: [], paths: [] }, m.minutes || {});
  const upMin = p => up({ minutes: Object.assign({}, mi, p) });
  const steps = A.prep(m), w = S.canWrite, live = () => A.byId('meetings', id) || m;
  const stepl = steps.length ? h('div', { class: 'stepl' }, steps.map(s => h('div', null, h('button', { class: 'chk' + (s.done ? ' on' : ''), type: 'button', disabled: !w || null, 'aria-label': '完成' + s.name, onclick: () => setPrep(m, s.id, !s.done) }),
    h('span', null, s.name, h('small', { class: 'muted' }, '　開會前 ' + s.offset + ' 個工作天' + (s.done && s.done.who ? '，' + A.pname(s.done.who) + '勾選' : ''))), h('span', { class: 'tag ' + ({ ok: 't-good', late: 't-bad', now: 't-blue' }[s.st] || '') }, s.due ? A.mdw(s.due) + (s.st === 'late' ? ' ' + lateTxt(s.due) : '') : '待定日期')))) : '';
  // 決議
  const decs = (mi.decisions || []).map(d => Object.assign({}, d)), saveD = () => upMin({ decisions: decs });
  const progIn = (d, i) => A.inp(d.prog, v => { decs[i].prog = v; saveD(); }, { multi: true, ph: '辦理情形，例如：10/20 已函送國土署', id: 'md-p' + i });
  const dbox = h('div', { class: 'decs' }, decs.map((d, i) => h('div', { class: 'dec' }, h('button', { class: 'chk' + (d.done ? ' on' : ''), type: 'button', disabled: !w || null, 'aria-label': '辦結', title: '辦結', onclick: () => { decs[i].done = !d.done; decs[i].doneAt = decs[i].done ? today() : ''; saveD(); } }),
    A.inp(d.text, v => { decs[i].text = v; saveD(); }, { multi: true, ph: '決議內容', id: 'md-t' + i }), A.sel(d.owner || '', A.peopleOpts('未指派'), v => { decs[i].owner = v; saveD(); }, { sm: true, id: 'md-o' + i }), dueBtn(d.due, v => { decs[i].due = v; saveD(); }, d.done),
    d.prog || !w ? h('span') : tx('辦理情形', e => { const r = e.currentTarget.closest('.dec'), t = progIn(d, i); e.currentTarget.style.visibility = 'hidden'; r.append(t); t.focus(); }, 'q'), w ? xbtn('刪除決議', () => { const del = () => { decs.splice(i, 1); saveD(); }; d.text ? A.confirm('刪除這條決議？', cut(d.text, 30), '刪除', del, true) : del(); }) : h('span'), d.prog ? progIn(d, i) : '')));
  const decAct = w ? h('div', { class: 'doc-btns' }, btn('新增決議', () => { decs.push({ text: '', owner: '', due: '', done: false }); saveD().then(() => { const l = document.querySelector('#view .xp .dec:last-child textarea'); if (l) l.focus(); }); }, 'sm'),
    decs.some(d => d.text && !d.taskId) ? btn('把決議轉成工項', async () => { for (let i = 0; i < decs.length; i++) { const d = decs[i]; if (!d.text || d.taskId) continue; const tid = A.newId(); await A.put('tasks', tid, { title: d.text, cat: '會議', status: d.done ? '完成' : '未開始', owners: d.owner ? [d.owner] : [], start: m.date || '', due: d.due || '', note: '', crit: false, source: { meeting: id } }); decs[i].taskId = tid; } saveD(); A.toast('決議已轉成工項。'); }, 'sm') : '',
    decs.some(d => d.text && !d.eventId) ? btn('把決議列入大事紀', async () => { if (S.eventsErr) { A.toast('大事紀還不能使用，請管理者更新 Firestore 規則。'); return; } let n = 0; for (let i = 0; i < decs.length; i++) { const d = decs[i]; if (!d.text || d.eventId) continue; const eid = A.newId(); if (await A.put('events', eid, { date: m.date || today(), title: d.text.slice(0, 60), detail: d.text, src: { meeting: id, kind: 'decision', di: i } })) { decs[i].eventId = eid; n++; } } if (n) { saveD(); A.toast('已把 ' + n + ' 條決議列入大事紀。'); } }, 'sm') : '') : '';
  // 檔案
  const files = h('div', { class: 'files' }, (mi.files || []).map((f, i) => h('div', { class: 'file' }, h('a', { href: f.url || '/_blob/' + f.id, target: '_blank', rel: 'noopener' }, f.name || '檔案'), h('small', null, f.size ? Math.round(f.size / 1024) + ' KB' : ''),
    w ? xbtn('移除檔案', () => A.confirm('移除「' + (f.name || '檔案') + '」？', '只從這場會議移除連結，檔案仍保留在平台儲存空間。', '移除', () => { const fs = mi.files.filter((_, j) => j !== i); upMin({ files: fs }); })) : '')));
  const pick = h('input', { type: 'file', accept: '.pdf,image/png,image/jpeg,image/webp', multiple: true, style: 'display:none', id: 'file-' + id });
  const drop = h('div', { class: 'drop', tabindex: 0, role: 'button', onclick: () => pick.click(), onkeydown: e => { if (e.key === 'Enter') pick.click(); } }, A.assets ? ['把會議紀錄 ', h('b', null, '拖到這裡'), ' 或點這裡選檔（PDF、圖片，單檔 20 MB 內）'] : '這個檢視無法上傳檔案（需要編輯權限）；可以先把伺服器路徑貼在下面。');
  const upload = async fl => { if (!A.assets) { A.toast('這個檢視無法上傳檔案。'); return; } const add = [];
    for (const f of fl) { if (/\.docx?$/i.test(f.name)) { A.toast('Word 檔請先另存成 PDF 再上傳。'); continue; }
      try { A.toast('上傳中：' + f.name); const r = await A.assets.upload(f); add.push({ id: r.id, url: r.url || null, name: f.name, size: r.sizeBytes, type: r.contentType, at: new Date().toISOString(), by: S.myUid || null }); }
      catch (e) { A.toast(e && e.code === 'too_large' ? f.name + ' 超過大小上限' : e && e.code === 'unsupported_type' ? f.name + ' 格式不支援，請轉成 PDF' : '上傳失敗：' + f.name); } }
    if (add.length) { const cur = (A.byId('meetings', id).minutes || {}).files || []; await upMin({ files: cur.concat(add) }); A.toast('已上傳 ' + add.length + ' 個檔案。'); } };
  pick.addEventListener('change', () => upload([...pick.files]));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('on'); }); drop.addEventListener('dragleave', () => drop.classList.remove('on'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('on'); upload([...e.dataTransfer.files]); });
  const pathIn = h('input', { class: 'in sm', placeholder: '伺服器路徑，例如 \\\\Chm22\\data\\…\\會議紀錄.docx', id: 'path-' + id, style: 'flex:1' });
  const paths = h('div', { class: 'files' }, (mi.paths || []).map((p, i) => h('div', { class: 'file' }, h('span', { class: 'mv-path', title: p }, p), h('span', { class: 'sp' }), tx('複製', () => A.copyText(p).then(ok => ok && A.toast('已複製路徑。'))), w ? xbtn('移除路徑', () => upMin({ paths: mi.paths.filter((_, j) => j !== i) })) : '')));
  const iss = (m.issues || []).map(Number);
  const issChips = h('div', { class: 'chips-in' }); for (let n = 1; n <= 24; n++) { const on = iss.includes(n); issChips.append(h('button', { type: 'button', 'aria-pressed': String(on), disabled: !S.canWrite, onclick: () => up({ issues: on ? iss.filter(x => x !== n) : iss.concat(n).sort((a, b) => a - b) }) }, n)); }
  const rks = A.meetRisks(m);
  const place = m.county || /公聽/.test((A.typeOf(m.type) || {}).name || '');
  const cur = mSec(m), nd = decs.filter(d => d.text).length, nv = m.minVer || (mi.latest || {}).ver || 0, nf = (mi.files || []).length + (mi.paths || []).length + nv;
  const tabs = h('div', { class: 'tabs xt', role: 'group', 'aria-label': '會議內容' }, [['base', '基本資料', 0], ['dec', '決議', nd], ['min', '紀錄與檔案', nf]].map(([k, t, n]) => h('button', { type: 'button', 'aria-pressed': String(cur === k), onclick: () => A.meetSec(id, k) }, t, n ? h('b', null, String(n)) : '')));
  const base = () => xp2([A.field('名稱', A.inp(m.title, v => up({ title: v }), { id: 'm-title' })),
      h('div', { class: 'fgrid' }, A.field('類型', A.sel(m.type || '', [['', '未分類'], ...types().map(t => [t.id, t.name])], v => up({ type: v }), { id: 'm-type' })), A.field('狀態', A.sel(m.status || '規劃中', MSTATUS, v => up({ status: v }), { id: 'm-st' })),
        A.field('開會日期', A.inp(m.date, v => A.changeMeetingDate(live(), v), { type: 'date', id: 'm-date' })), A.field('時間', A.inp(m.time, v => up({ time: v }), { ph: '14:00', id: 'm-time' })),
        A.field('地點', A.inp(m.place, v => up({ place: v }), { id: 'm-place' })), held(m) && !m.latest ? '' : A.field('最晚召開日', A.inp(m.latest, v => up({ latest: v }), { type: 'date', id: 'm-latest' })),
        place ? A.field('縣市', A.sel(m.county || '', [['', '（地圖用）'], ...COUNTIES], v => up({ county: v }), { id: 'm-county' })) : ''),
      rks.length || steps.length ? xsec('會前步驟', steps.length ? '從開會日往前推工作天' : '', riskList(rks), stepl) : ''],
      [h('div', { class: 'fgrid' }, A.field('主持人', A.inp(m.chair, v => up({ chair: v }), { id: 'm-chair', ph: '例如：○○組○組長' })), A.field('聯絡人', A.inp(m.contactPerson, v => up({ contactPerson: v }), { id: 'm-cp', ph: '姓名及電話' }))),
        A.field('出席者', attPicker(m), true), A.field('其他出席', A.inp(m.attendNote, v => up({ attendNote: v }), { multi: true, id: 'm-attn', ph: '不在通訊錄的單位或人員，一行一個' }), true),
        A.field('討論的議題', issChips, true),
        A.field('下載', h('div', { class: 'tg' }, ['議程', '開會通知單', '簽到表', '會議紀錄'].map(k => tx(k, () => A.meetDoc(live(), k))), tx('進度簡報', () => A.progressPpt(live()))), true),
        A.field('LINE', h('div', null, tx('通知文字', () => A.lineMeetingModal(live()))))]);
  const dec = () => h('div', { class: 'sec' }, nd ? h('p', { class: 'cap', style: 'margin:0' }, '辦結 ' + decs.filter(d => d.done).length + ' / ' + nd) : h('p', { class: 'cap', style: 'margin:0' }, '還沒有決議。'), dbox, decAct);
  const min = () => [xp2([xsec('會議紀錄', '每次修正傳一版，會比對改了哪裡', minutesBox(m)), xsec('重點摘要', '', A.inp(mi.summary, v => upMin({ summary: v }), { multi: true, ph: '討論了什麼、結論是什麼', id: 'm-sum' }))],
      [xsec('檔案', '', files, paths, w && A.assets ? [drop, pick] : '', w ? h('div', { class: 'toolbar' }, pathIn, btn('加入路徑', () => { const v = pathIn.value.trim(); if (v) upMin({ paths: (mi.paths || []).concat(v) }); }, 'sm')) : '')]),
    m.type === 'reading' || (m.keys || []).length ? xsec('導讀重點', (m.keys || []).length ? m.keys.length + ' 條' : '', (m.keys || []).length ? h('div', { class: 'kp-list' }, m.keys.map((k, i) => kpCard(m, k, i, { inline: true }))) : '', h('div', { class: 'tg' }, w ? tx('新增重點', () => kpEdit(live())) : '', tx('看各場重點', () => { S.issView = 'tl'; try { localStorage.setItem('gt-iv', 'tl'); } catch (_) {} S.drawer = null; A.go('issues'); }))) : ''];
  return { title: m.title || '會議', actions: delBtn('meetings', id, '會議'), body: [tabs, { base, dec, min }[cur](), logLine(m)] };
};
A.drawers.issue = function (id) {
  const i = A.byId('issues', id); if (!i) return null;
  const up = d => A.patch('issues', id, d); const nt = Object.assign({}, i.notes || {});
  const note = (k, label) => A.field(label, A.inp(nt[k], v => { nt[k] = v; up({ notes: Object.assign({}, nt) }); }, { multi: true, id: 'i-' + k }), true);
  const dis = S.meetings.filter(m => (m.issues || []).map(Number).includes(Number(i.no))).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  const hist = h('div', null, dis.length ? dis.map(m => { const mi = m.minutes || {};
    return h('div', { class: 'ms' }, h('span', { class: 'dd' }, m.date ? A.mdw(m.date) : '未定'), h('div', null, h('button', { type: 'button', class: 'pl-lk2', onclick: () => A.openDrawer('meeting', m.id) }, h('b', { class: 'n5' }, m.title || '會議')),
      mi.summary ? h('p', null, mi.summary) : '', (mi.decisions || []).length ? h('div', { class: 'tg' }, mi.decisions.map(d => h('span', null, (d.done ? '✓ ' : '') + d.text))) : '')); }) : h('p', { class: 'cap', style: 'margin:0' }, '還沒有會議標上這個議題。'));
  const n = pagesOf(i);
  const kc = A.issueKeyCards(i.no), np = A.planIssueCount(i.no);
  return { title: '議題 ' + i.no + (i.name ? '　' + i.name : ''), body: [xp2([
    A.field('名稱', A.inp(i.name, v => up({ name: v }), { id: 'i-name' })),
    h('div', { class: 'fgrid' }, A.field('導讀人', A.sel(i.reader || '', A.peopleOpts(), v => up({ reader: v }), { id: 'i-reader' })), A.field('狀態', A.sel(i.status || '未開始', ISTATUS, v => up({ status: v }), { id: 'i-st' })),
      A.field('摘要期限', A.inp(i.summaryDue, v => up({ summaryDue: v }), { type: 'date', id: 'i-due' })), A.field('報告頁碼', h('span', { class: 'num' }, i.pages ? '印刷 ' + i.pages[0] + '–' + i.pages[1] + '（' + n + ' 頁）' : '未設定')),
      A.field('工作小組', A.sel(i.group || '', [['', '未設定'], ...GROUPS], v => up({ group: v }), { id: 'i-group' })), A.field('處理方式', A.sel(i.handling || '', [['', '待定'], '修正全國國土計畫', '修正其他相關規定', '不修'], v => up({ handling: v }), { id: 'i-hand' })), A.field('對應章節', A.inp(i.chapter, v => up({ chapter: v }), { id: 'i-chap', ph: '例如：第八章' }))),
    xsec('導讀內容', '', note('bg', '背景'), note('content', '主要內容'), note('qa', '外界問答'), note('next', '後續研議'), note('practice', '實務對照'), note('open', '待釐清'))], [
    !isCK(i) ? xsec('與國土署往來', (i.talks || []).length + ' 筆', A.field('處理狀態', agStateSel(i)), A.field('我方意見', A.inp((i.ag || {}).stance, v => up({ ag: Object.assign({}, i.ag || {}, { stance: v }) }), { multi: true, id: 'i-agst' }), true), agTalkList(i), S.canWrite ? h('p', { style: 'margin:0' }, tx('新增往來紀錄', e => agTalkEdit(i, null, e.currentTarget.parentNode))) : '') : '',
    kc ? xsec('導讀重點', '', kc) : '', xsec('討論過的會議', dis.length ? dis.length + ' 場' : '', hist),
    np ? xsec('影響的草案條文', np + ' 處', h('div', null, tx('到草案修訂看這 ' + np + ' 處', () => { S.drawer = null; A.planGoIssue(i.no); }))) : '', logLine(i)])] };
};
A.drawers.letter = function (id) {
  const l = A.byId('letters', id); if (!l) return null; const up = d => A.patch('letters', id, d);
  return { title: l.subject || '公文', actions: delBtn('letters', id, '公文'), body: [xp2([
    h('div', { class: 'fgrid' }, A.field('類別', A.sel(l.kind || '收文', ['收文', '發文'], v => up({ kind: v }), { id: 'l-kind' })), A.field('日期', A.inp(l.date, v => up({ date: v }), { type: 'date', id: 'l-date' })),
      A.field('文號', A.inp(l.no, v => up({ no: v }), { id: 'l-no' })), A.field('辦理期限', A.inp(l.due, v => up({ due: v }), { type: 'date', id: 'l-due' })),
      A.field('承辦', A.sel(l.owner || '', A.peopleOpts(), v => up({ owner: v }), { id: 'l-owner' })), A.field('狀態', A.sel(l.status || '待辦', ['待辦', '已辦結'], v => up({ status: v }), { id: 'l-st' }))), logLine(l)],
    [A.field('主旨', A.inp(l.subject, v => up({ subject: v }), { multi: true, id: 'l-sub' }), true), A.field('備註', A.inp(l.note, v => up({ note: v }), { multi: true, id: 'l-note' }), true)])] };
};
A.drawers.review = function (id) {
  const r = A.byId('reviews', id); if (!r) return null; const up = d => A.patch('reviews', id, d);
  return { title: (r.report || '審查意見') + (r.who ? '　' + r.who : ''), actions: delBtn('reviews', id, '審查意見'), body: [xp2([
    h('div', { class: 'fgrid' }, A.field('報告', A.sel(r.report || '工作計畫書', ['工作計畫書', '期中報告', '期末報告', '總結報告'], v => up({ report: v }), { id: 'r-rep' })), A.field('委員或單位', A.inp(r.who, v => up({ who: v }), { id: 'r-who' })),
      A.field('負責', A.sel(r.owner || '', A.peopleOpts(), v => up({ owner: v }), { id: 'r-owner' })), A.field('狀態', A.sel(r.status || '未回應', ['未回應', '已回應'], v => up({ status: v }), { id: 'r-st' }))),
    A.field('意見', A.inp(r.opinion, v => up({ opinion: v }), { multi: true, id: 'r-op' }), true), logLine(r)],
    [A.field('回應', A.inp(r.response, v => up({ response: v }), { multi: true, id: 'r-res' }), true), A.field('修正頁次', A.inp(r.pages, v => up({ pages: v }), { id: 'r-pages' }))])] };
};

/* ---------- 通訊錄、會議文件、審查意見回應對照表 ---------- */
const CKINDS = ['專家學者', '中央機關', '地方政府', '團體', '其他'];
const PROJ_NAME = '全國國土計畫通盤檢討法定作業';
const CN_NUM = '一二三四五六七八九十';
const cnN = i => (i < 10 ? CN_NUM[i] : i < 20 ? '十' + (i === 10 ? '' : CN_NUM[i - 11]) : String(i + 1));
const rocLong = d => { if (!d) return '　　年　　月　　日'; const x = A.parse(d); return '中華民國 ' + (x.getFullYear() - 1911) + ' 年 ' + (x.getMonth() + 1) + ' 月 ' + x.getDate() + ' 日（星期' + '日一二三四五六'[x.getDay()] + '）'; };
const attList = m => { const cs = S.contacts || []; return (m.attendees || []).map(id => cs.find(c => c.id === id)).filter(Boolean); };
const extraAtt = m => String(m.attendNote || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
A.newContact = async function () { const id = A.newId(); if (await A.put('contacts', id, { name: '', org: '', title: '', phone: '', email: '', kind: '專家學者', note: '' })) A.openDrawer('contact', id); };
A.drawers.contact = function (id) {
  const c = A.byId('contacts', id); if (!c) return null; const up = d => A.patch('contacts', id, d);
  const ms = S.meetings.filter(m => (m.attendees || []).includes(id)).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  return { title: c.name || '聯絡人', actions: delBtn('contacts', id, '聯絡人'), body: [xp2([
    h('div', { class: 'fgrid' }, A.field('姓名', A.inp(c.name, v => up({ name: v }), { id: 'c-name' })), A.field('類別', A.sel(c.kind || '專家學者', CKINDS, v => up({ kind: v }), { id: 'c-kind' })),
      A.field('單位', A.inp(c.org, v => up({ org: v }), { id: 'c-org' })), A.field('職稱', A.inp(c.title, v => up({ title: v }), { id: 'c-title' })),
      A.field('電話', A.inp(c.phone, v => up({ phone: v }), { id: 'c-phone' })), A.field('Email', A.inp(c.email, v => up({ email: v }), { id: 'c-email' }))),
    A.field('專長與備註', A.inp(c.note, v => up({ note: v }), { multi: true, id: 'c-note', ph: '專長領域、聯絡注意事項' }), true), logLine(c)],
    [xsec('出席過的會議', ms.length ? ms.length + ' 場' : '', ms.length ? h('div', null, ms.map(m => h('button', { class: 'rowx', type: 'button', onclick: () => A.openDrawer('meeting', m.id) }, h('span', { class: 'dd' }, m.date ? A.mdw(m.date) : '未定'), h('b', null, m.title || '會議'), stTag(m.status || '規劃中'))))
        : h('p', { class: 'cap', style: 'margin:0' }, '在會議的「出席者」加入後，會出現在這裡。'))])] };
};
function attPicker(m) {
  const cs = S.contacts || [], sel = (m.attendees || []).filter(id => cs.some(c => c.id === id));
  const set = v => A.patch('meetings', m.id, { attendees: v });
  const box = h('div', { class: 'att-box' });
  sel.forEach(id => { const c = cs.find(x => x.id === id); box.append(h('span', { class: 'att' }, (c.org ? c.org + '　' : '') + (c.name || ''), S.canWrite ? h('button', { type: 'button', 'aria-label': '移除出席者', onclick: () => set(sel.filter(x => x !== id)) }, '×') : '')); });
  if (S.canWrite && cs.length) {
    const s = h('select', { class: 'in sm', id: 'm-att-add', style: 'width:auto;max-width:100%' }, h('option', { value: '' }, '加入出席者'));
    CKINDS.forEach(k => { const g = cs.filter(c => (c.kind || '其他') === k && !sel.includes(c.id)); if (g.length) s.append(h('optgroup', { label: k }, g.map(c => h('option', { value: c.id }, (c.org ? c.org + '　' : '') + (c.name || ''))))); });
    s.addEventListener('change', () => { const v = s.value; s.blur(); if (v) set(sel.concat(v)); });
    box.append(s);
  }
  if (!cs.length) box.append(h('small', { class: 'muted' }, '通訊錄還沒有人，先到文件頁的通訊錄新增。'));
  return box;
}
A.meetDoc = async function (m, kind) {
  const P = A.docx.para, T = m.title || '會議', when = rocLong(m.date) + (m.time ? '　' + m.time : '');
  const base = (m.date ? m.date.replace(/-/g, '') + '_' : '') + T.replace(/[\\/:*?"<>|]/g, '_');
  let x = '';
  if (kind === '開會通知單') {
    const who = attList(m).map(c => c.org ? c.org + (c.title || c.name ? '（' + [c.title, c.name].filter(Boolean).join(' ') + '）' : '') : c.name).concat(extraAtt(m));
    const L = (k, v) => P(k + '：' + (v || ''), { left: 1680, hanging: 1680, after: 100 });
    x += P('開會通知單', { b: true, sz: 20, align: 'center', after: 300 });
    x += L('受文者', '如出席者') + L('發文日期', rocLong(today()).replace(/（.*$/, '')) + L('開會事由', T) + L('開會時間', when) + L('開會地點', m.place) + L('主持人', m.chair)
      + L('聯絡人及電話', m.contactPerson) + L('出席者', who.join('、')) + L('列席者', '') + L('副本', '')
      + L('備註', (m.issues || []).length ? '本次討論議題：' + m.issues.map(n => '議題 ' + n).join('、') : '');
  } else if (kind === '簽到表') {
    x += P(T + '　簽到表', { b: true, sz: 18, align: 'center', after: 160 });
    x += P('時間：' + when, { sz: 12, after: 0 }) + P('地點：' + (m.place || ''), { sz: 12, after: 0 }) + P('主持人：' + (m.chair || '') + '　　　　　　　　　　紀錄：', { sz: 12, after: 160 });
    const rows = [['單位', '職稱', '姓名', '簽名']].concat(attList(m).map(c => [c.org || '', c.title || '', c.name || '', ''])).concat(extraAtt(m).map(s => [s, '', '', '']));
    while (rows.length < 17) rows.push(['', '', '', '']);
    x += A.docx.tbl([3000, 1900, 1900, 2838], rows, { header: true, sz: 12, rowH: 620 });
  } else if (kind === '議程') {
    x = A.agendaXml(m);
  } else {
    const mi = m.minutes || {}, decs = mi.decisions || [];
    const L = (k, v) => P(k + (v || ''), { left: 560, hanging: 560, after: 80 });
    const S2 = (i, t) => P('（' + cnN(i) + '）' + t, { left: 1400, hanging: 840, after: 60 });
    x += P(T + '　會議紀錄', { b: true, sz: 18, align: 'center', after: 300 });
    x += L('一、時間：', when) + L('二、地點：', m.place) + L('三、主持人：', (m.chair || '') + '　　　　　紀錄：') + L('四、出（列）席人員：', '詳簽到表');
    x += L('五、討論事項及重點摘要：', mi.summary ? '' : '（請填寫）');
    String(mi.summary || '').split(/\n+/).map(s => s.trim()).filter(Boolean).forEach((s, i) => { x += S2(i, s.replace(/^[（(]?[一二三四五六七八九十\d]+[）)、.．]\s*/, '')); });
    x += L('六、結論（決議）：', decs.length ? '' : '（請填寫）');
    decs.forEach((d, i) => { const tail = [A.pname(d.owner), d.due ? A.md(d.due) + ' 前完成' : ''].filter(Boolean).join('，'); x += S2(i, (d.text || '') + (tail ? '（' + tail + '）' : '')); });
    x += L('七、散會：', '');
  }
  await A.makeDocx(base + '_' + kind + '.docx', x);
};
A.reviewDoc = async function (rp) {
  const rs = reviewsOf(rp);
  if (!rs.length) { A.toast('「' + rp + '」還沒有審查意見。'); return; }
  const order = []; rs.forEach(r => { const w = r.who || '未填委員／單位'; if (!order.includes(w)) order.push(w); });
  const rows = [['編號', '審查意見', '回應說明', '修正頁次']];
  order.forEach((w, gi) => { rows.push({ span: w }); rs.filter(r => (r.who || '未填委員／單位') === w).forEach((r, i) => rows.push([{ t: (gi + 1) + '-' + (i + 1), align: 'center' }, r.opinion || '', r.response || '（待回應）', { t: r.pages || '', align: 'center' }])); });
  const x = A.docx.para('「' + PROJ_NAME + '」' + rp + '審查意見回應對照表', { b: true, sz: 16, align: 'center', after: 240 }) + A.docx.tbl([900, 3770, 3768, 1200], rows, { header: true, sz: 12 });
  await A.makeDocx(rp + '_審查意見回應對照表.docx', x, { sz: 12 });
};

/* ---------- 前置工項（相依）：前置延誤、排程衝突、甘特圖連線 ---------- */
A.depRisk = function (t, seen) {
  seen = seen || new Set(); const out = [], td = today();
  (t.deps || []).forEach(d => { if (seen.has(d)) return; seen.add(d); const p = A.byId('tasks', d); if (!p) return;
    if (p.status !== '完成' && p.due && p.due < td) out.push(p.title); out.push(...A.depRisk(p, seen)); });
  return [...new Set(out)];
};
A.depConflict = t => { const s = t.start || t.due; return s ? (t.deps || []).map(d => A.byId('tasks', d)).filter(p => p && p.status !== '完成' && p.due && p.due >= s).map(p => p.title) : []; };
function depEditor(t, up) {
  const deps = (t.deps || []).map(d => A.byId('tasks', d)).filter(Boolean), td = today();
  const succ = S.tasks.filter(u => (u.deps || []).includes(t.id));
  const desc = new Set(); const walk = id => S.tasks.forEach(u => { if ((u.deps || []).includes(id) && !desc.has(u.id)) { desc.add(u.id); walk(u.id); } }); walk(t.id);
  const set = v => up ? up({ deps: v }, true) : A.patch('tasks', t.id, { deps: v });
  const li = (d, rm) => h('div', { class: 'dep' + (d.status === '完成' ? ' done' : d.due && d.due < td ? ' late' : '') },
    h('button', { type: 'button', class: 'dep-t', onclick: () => A.openDrawer('task', d.id) }, d.title || '工項'), h('small', null, d.due ? A.md(d.due) : ''), stTag(d.status || '未開始'),
    rm && S.canWrite ? h('button', { type: 'button', class: 'dep-x', 'aria-label': '移除前置工項', onclick: () => set((t.deps || []).filter(x => x !== d.id)) }, '×') : '');
  const box = h('div', { class: 'sec deps' }, h('h4', null, '前置工項', h('small', null, deps.length ? '完成 ' + deps.filter(d => d.status === '完成').length + ' / ' + deps.length : '要先等哪些做完')));
  deps.forEach(d => box.append(li(d, true)));
  if (t.status !== '完成') { const rk = A.depRisk(t), cf = A.depConflict(t);
    if (rk.length) box.append(h('div', { class: 'rk bad', style: 'margin-top:6px' }, ic(I_ALERT), '前置延誤：' + rk.join('、')));
    if (cf.length) box.append(h('div', { class: 'rk warn', style: 'margin-top:6px' }, ic(I_ALERT), '排程衝突：開始日早於前置工項的期限（' + cf.join('、') + '）')); }
  if (S.canWrite) {
    const opts = S.tasks.filter(u => u.id !== t.id && !desc.has(u.id) && !(t.deps || []).includes(u.id)).sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1));
    const s = h('select', { class: 'in sm', id: 't-dep-add', style: 'width:auto;max-width:100%;margin-top:8px' }, h('option', { value: '' }, '加前置工項'),
      [['我們的工項', opts.filter(u => !A.isExt(u))], [A.EXT_CAT, opts.filter(u => A.isExt(u) && !u.off)]].map(([g, l]) => l.length ? h('optgroup', { label: g }, l.map(u => h('option', { value: u.id }, (u.due ? (A.isExt(u) ? A.roc(u.due) : A.md(u.due)) + '　' : '') + (u.title || '工項')))) : ''));
    s.addEventListener('change', () => { const v = s.value; s.blur(); if (v) set((t.deps || []).concat(v)); });
    box.append(s);
  }
  if (succ.length) { box.append(h('h4', { style: 'margin-top:16px' }, '在等這項的工項', h('small', null, succ.length + ' 項'))); succ.forEach(d => box.append(li(d, false))); }
  return box;
}
function gxLinks(body, pos, W, LW, dated) {
  const NS = 'http://www.w3.org/2000/svg', td = today();
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'gx-links'); svg.setAttribute('width', W); svg.setAttribute('height', body.scrollHeight); svg.style.left = LW + 'px';
  const defs = document.createElementNS(NS, 'defs');
  [['n', 'var(--ink-2)'], ['c', 'var(--bad)'], ['r', 'var(--bad)']].forEach(([id, col]) => { const m = document.createElementNS(NS, 'marker'); m.setAttribute('id', 'gxa-' + id); m.setAttribute('viewBox', '0 0 8 8'); m.setAttribute('refX', '7'); m.setAttribute('refY', '4'); m.setAttribute('markerWidth', '7'); m.setAttribute('markerHeight', '7'); m.setAttribute('orient', 'auto-start-reverse'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M0,0 L8,4 L0,8 z'); p.setAttribute('style', 'fill:' + col); m.append(p); defs.append(m); });
  svg.append(defs); let hidden = 0;
  dated.forEach(t => (t.deps || []).forEach(d => {
    const P = pos[d], Q = pos[t.id]; if (!P || !Q) { if (A.byId('tasks', d)) hidden++; return; }
    const y1 = P.row.offsetTop + P.row.offsetHeight / 2, y2 = Q.row.offsetTop + Q.row.offsetHeight / 2, pred = A.byId('tasks', d);
    const kind = pred && pred.status !== '完成' && pred.due && pred.due < td ? 'r' : pred && pred.crit && t.crit ? 'c' : 'n';
    const xa = P.x2, xb = Q.x1, gap = 6; let ds;
    if (xb - gap > xa + gap) { const mx = Math.max(xa + gap, xb - gap); ds = 'M' + xa + ',' + y1 + ' H' + mx + ' V' + y2 + ' H' + xb; }
    else { const my = y2 - (y2 > y1 ? 11 : -11); ds = 'M' + xa + ',' + y1 + ' H' + (xa + gap) + ' V' + my + ' H' + (xb - gap) + ' V' + y2 + ' H' + xb; }
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ds); p.setAttribute('class', kind); p.setAttribute('marker-end', 'url(#gxa-' + kind + ')');
    const ti = document.createElementNS(NS, 'title'); ti.textContent = (pred ? pred.title : '') + ' → ' + t.title; p.append(ti); svg.append(p);
  }));
  body.append(svg);
  return hidden;
}
/* ---------- 甘特圖輸出：A4 橫式，畫在 canvas 上再組 PDF／列印版 ---------- */
const gxFilterText = () => { const f = S.f, out = []; if (f.owner) out.push('負責：' + A.pname(f.owner)); if (f.cat) out.push(f.cat); if (f.status === 'open') out.push('未完成'); else if (f.status !== 'all') out.push(f.status); if (f.q) out.push('關鍵字：' + f.q); if (S.gCrit) out.push('只看關鍵'); return out.join('　') || '全部工項'; };
async function ganttPages() {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const list = filteredTasks().filter(t => !S.gCrit || t.crit), dated = list.filter(t => t.due || t.start), und = list.length - dated.length;
  if (!dated.length) throw new Error('nogantt');
  // 顏色和畫面相同：長條看分類、圓點看狀態、綠線是今天、橘色虛線是契約期限
  const C = { bad: '#b3261e', bads: '#fde8e6', ink: '#14191c', ink2: '#3f484e', line: '#cad2d6', sf2: '#f4f7f8', off: 'rgba(20,25,28,.05)', grid: 'rgba(20,25,28,.13)', acc: '#3b7a0a', or: '#e2602a', done: '#a9d86d', k: ['#d5dce0', '#ffd98a', '#c9c4fb', '#bfe3f7', '#a8dc62', '#ffbfa6'], st: { 未開始: '#c3ccd1', 進行中: '#77c21b', 待確認: '#f0b429', 完成: '#3b7a0a' } };
  const dot = (ctx, x, y, s) => { ctx.fillStyle = C.st[s] || C.st.未開始; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill(); };
  const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', td = today();
  let min = td, max = td;
  dated.forEach(t => { const a = t.start || t.due, e = t.due || t.start; if (a < min) min = a; if (e > max) max = e; if (a > max) max = a; });
  const ex = A.exPhases(), exOn = S.gFold.has('+' + A.EXT_CAT); if (S.gZoom === 'month' || exOn) ex.forEach(p => { if (p.a < min) min = p.a; if (p.b > max) max = p.b; }); // 期間和畫面一致
  min = A.addDays(min, -1); max = A.addDays(max, 1);
  const days = A.diff(max, min) + 1, dates = []; for (let i = 0; i < days; i++) dates.push(A.addDays(min, i));
  const rows = ex.length ? [{ k: 'x' }] : []; if (exOn) ex.forEach((p, i) => p.items.forEach(t => rows.push({ k: 't', t, ext: true, kc: PK[i % PK.length] })));
  const byStart = (p, q) => { const a = p.start || p.due, b = q.start || q.due; return a < b ? -1 : a > b ? 1 : 0; };
  CATS.concat([...new Set(dated.map(t => t.cat || '其他'))].filter(c => !CATS.includes(c))).forEach(c => { const items = dated.filter(t => (t.cat || '其他') === c); if (!items.length) return;
    const ss = items.map(t => t.start || t.due).sort(), ee = items.map(t => t.due || t.start).sort();
    rows.push({ k: 'g', kc: catK(c), label: c + '（' + items.filter(t => t.status === '完成').length + '/' + items.length + '）', a: ss[0], e: ee[ee.length - 1] }); items.sort(byStart).forEach(t => rows.push({ k: 't', t, kc: catK(c) })); });
  const SC = 2, PW = 1123, PH = 794, M = 28, LW = 300, TH = 56, MH = 18, DH = 20, HH = MH + DH, RH = 20, FH = 30;
  const X0 = M + LW, TW = PW - M - X0, DW = TW / days, hy = M + TH, bodyTop = hy + HH, per = Math.max(1, Math.floor((PH - M - FH - bodyTop) / RH));
  const thin = DW * 30 < 66; if (thin && ex.length) rows.splice(1, 0, { k: 'y' }); // 期間很長、一個月寫不下「115 年 10 月」：年份放上排、月份放下排，階段帶加高成兩列
  const xd = d => X0 + A.diff(d, min) * DW, npg = Math.ceil(rows.length / per);
  const dls = S.project.startDate ? A.deliverables().map(v => ({ n: v.name, d: A.delivDue(v) })).filter(v => v.d >= min && v.d <= max) : [];
  const fit = (ctx, tx, w) => { if (ctx.measureText(tx).width <= w) return tx; let s2 = tx; while (s2.length > 1 && ctx.measureText(s2 + '…').width > w) s2 = s2.slice(0, -1); return s2 + '…'; };
  const wrap2 = (ctx, tx, w) => { const out = ['']; (exSeg ? [...exSeg.segment(tx)].map(g => g.segment) : [...tx]).forEach(g => { const i = out.length - 1; if (out[i] && ctx.measureText(out[i] + g).width > w) out.push(g); else out[i] += g; }); return out.length > 2 ? [out[0], fit(ctx, out.slice(1).join(''), w)] : out; };
  const rr = (ctx, x, y, w, hh, rad) => { rad = Math.min(1, hh / 2, w / 2); ctx.beginPath(); ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + hh, rad); ctx.arcTo(x + w, y + hh, x, y + hh, rad); ctx.arcTo(x, y + hh, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath(); };
  const vline = (ctx, x, y1, y2, col, w, dash) => { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, y1); ctx.lineTo(Math.round(x) + .5, y2); ctx.stroke(); ctx.restore(); };
  const hline = (ctx, x1, x2, y, col, w) => { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(x1, Math.round(y) + .5); ctx.lineTo(x2, Math.round(y) + .5); ctx.stroke(); ctx.restore(); };
  const now = new Date(), stampTxt = (now.getMonth() + 1) + '/' + now.getDate() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const pages = [];
  for (let p = 0; p < npg; p++) {
    const cv = document.createElement('canvas'); cv.width = PW * SC; cv.height = PH * SC; const ctx = cv.getContext('2d'); ctx.scale(SC, SC);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH); ctx.textBaseline = 'middle';
    ctx.fillStyle = C.ink; ctx.font = '700 18px ' + FONT; ctx.textAlign = 'left'; ctx.fillText('國土通檢專案控管｜時程甘特圖', M, M + 12);
    ctx.font = '11px ' + FONT; ctx.fillStyle = C.ink2;
    ctx.fillText(fit(ctx, '115A-044　' + gxFilterText() + '　' + A.roc(min) + ' – ' + A.roc(max) + (und ? '　' + und + ' 項未排日期（未列入）' : ''), PW - 2 * M - 260), M, M + 34);
    ctx.textAlign = 'right'; ctx.fillText('輸出時間 ' + stampTxt, PW - M, M + 12);
    if (dls.length) { ctx.fillStyle = '#b3420f'; ctx.font = '700 11px ' + FONT; ctx.fillText(dls.map(v => '▌' + A.md(v.d) + ' ' + v.n).join('　'), PW - M, M + 34); }
    hline(ctx, M, PW - M, hy - 7, C.ink, 1.5);
    ctx.fillStyle = C.sf2; ctx.fillRect(M, hy, PW - 2 * M, HH);
    ctx.fillStyle = C.ink2; ctx.font = '11px ' + FONT; ctx.textAlign = 'left'; ctx.fillText('工項', M + 8, hy + HH / 2);
    let ms = 0; const mons = [];
    for (let i = 0; i <= days; i++) { if (i === days || dates[i].slice(8) === '01' || i === 0) { if (i > 0) { const x1 = X0 + ms * DW, x2 = X0 + i * DW, mo = +dates[ms].slice(5, 7); ctx.save(); ctx.beginPath(); ctx.rect(x1, hy, (thin ? PW - M : x2) - x1, MH); ctx.clip(); ctx.fillStyle = C.ink; ctx.font = '500 11px ' + FONT;
      if (!thin || !ms || mo === 1) ctx.fillText((+dates[ms].slice(0, 4) - 1911) + ' 年' + (thin ? '' : ' ' + mo + ' 月'), x1 + 5, hy + MH / 2); ctx.restore(); if (thin) mons.push([x1, x2, mo]); if (!thin || mo === 1) vline(ctx, x1, hy, hy + MH, C.line, 1); } ms = i; } }
    hline(ctx, X0, PW - M, hy + MH, C.line, 1);
    const dy = hy + MH; ctx.font = (DW >= 15 ? 10 : 9) + 'px ' + FONT; ctx.textAlign = 'center';
    dates.forEach((d, i) => { const x = X0 + i * DW, dt = A.parse(d), dl = dls.some(v => v.d === d);
      // 格子窄的時候，今天和契約期限只在下緣畫一小段，才不會蓋住旁邊的日期
      if (dl || d === td) { ctx.fillStyle = dl ? C.or : C.acc; ctx.fillRect(x, DW >= 11 ? dy : dy + DH - 4, Math.max(DW, 3), DW >= 11 ? DH : 4); ctx.fillStyle = DW >= 11 ? '#fff' : C.ink2; }
      else { if (A.isOff(d) && !thin) { ctx.fillStyle = C.off; ctx.fillRect(x, dy, DW, DH); } ctx.fillStyle = C.ink2; }
      if (DW >= 11 || (dt.getDay() === 1 && DW * 7 >= 26)) ctx.fillText(DW >= 11 ? String(dt.getDate()) : (dt.getMonth() + 1) + '/' + dt.getDate(), DW >= 11 ? x + DW / 2 : Math.max(x + DW / 2, X0 + 14), dy + DH / 2); });
    mons.forEach(([x1, x2, mo]) => { vline(ctx, x1, dy, dy + DH, C.line, 1); ctx.fillStyle = C.ink2; if (x2 - x1 > 12) ctx.fillText(String(mo), (x1 + x2) / 2, dy + DH / 2); });
    const pr = rows.slice(p * per, (p + 1) * per), bodyH = pr.length * RH, yEnd = bodyTop + bodyH;
    dates.forEach((d, i) => { const x = X0 + i * DW; if (A.isOff(d)) { ctx.fillStyle = C.off; ctx.fillRect(x, bodyTop, DW, bodyH); } if (DW >= 8 || A.parse(d).getDay() === 1) vline(ctx, x, bodyTop, yEnd, C.grid, .5); });
    pr.forEach((row, i) => { const y = bodyTop + i * RH;
      if (row.k === 'y') { /* 階段帶的第二列，已經和上一列一起畫了 */ }
      else if (row.k === 'x') { const bh = thin ? RH * 2 : RH; ctx.fillStyle = C.sf2; ctx.fillRect(M, y, PW - 2 * M, bh); ctx.fillStyle = C.ink; ctx.font = '700 12px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(A.EXT_CAT, M + 8, y + bh / 2);
        ex.forEach((v, vi) => { const a = v.x1 < min ? min : v.x1, b = v.x2 > max ? max : v.x2; if (a > b) return; const x1 = xd(a) + 1, w = Math.max(xd(b) + DW - 1 - x1, 2);
          ctx.globalAlpha = v.st === 'past' ? .6 : 1; ctx.fillStyle = C.k[PK[vi % PK.length]]; rr(ctx, x1, y + 2, w, bh - 4, 4); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = C.ink; ctx.font = (v.st === 'now' ? '700' : '500') + ' 10.5px ' + FONT; ctx.textAlign = 'center';
          let ls = [v.name]; if (ctx.measureText(v.name).width > w - 6) { ctx.font = '500 9px ' + FONT; ls = thin ? wrap2(ctx, v.name, w) : [fit(ctx, v.name, w)]; }
          if (w > 26) ls.forEach((s, n) => ctx.fillText(s, x1 + w / 2, y + bh / 2 + (n - (ls.length - 1) / 2) * 12)); }); }
      else if (row.k === 'g') { ctx.fillStyle = C.sf2; ctx.fillRect(M, y, PW - 2 * M, RH); ctx.fillStyle = C.ink; ctx.font = '700 12px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(fit(ctx, row.label, LW - 34), M + 24, y + RH / 2); ctx.fillStyle = C.k[row.kc]; rr(ctx, M + 8, y + RH / 2 - 5, 10, 10, 2.5); ctx.fill();
        const x1 = xd(row.a) + 1, x2 = xd(row.e) + DW - 1; ctx.globalAlpha = .4; ctx.fillStyle = C.ink2; rr(ctx, x1, y + RH / 2 - 3, Math.max(x2 - x1, 4), 6, 3); ctx.fill(); ctx.globalAlpha = 1; }
      else { const t = row.t, st = t.status || '未開始', done = st === '完成', late = !row.ext && t.due && t.due < td && !done, risk = !done && A.depRisk(t).length;
        dot(ctx, M + 12, y + RH / 2, st);
        ctx.fillStyle = done ? C.ink2 : (risk || late ? C.bad : C.ink); ctx.font = '11.5px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(fit(ctx, (row.ext ? exName(t) : t.title || ''), LW - (t.crit ? 62 : 30)), M + 20, y + RH / 2);
        if (t.crit) { ctx.fillStyle = C.ink2; ctx.font = '10px ' + FONT; ctx.textAlign = 'right'; ctx.fillText('關鍵', X0 - 8, y + RH / 2); }
        const a = t.start || t.due, e = t.due || t.start, a1 = a <= e ? a : e, e1 = a <= e ? e : a, x1 = xd(a1) + 1, w = Math.max(xd(e1) + DW - 1 - x1, 4), by = y + 4, bh = RH - 8;
        ctx.fillStyle = done ? C.done : late ? C.bads : C.k[row.kc] || C.k[0]; rr(ctx, x1, by, w, bh, 3); ctx.fill();
        if (st === '進行中' && !late && td >= a1) { ctx.save(); rr(ctx, x1, by, w, bh, 3); ctx.clip(); ctx.fillStyle = 'rgba(20,25,28,.2)'; ctx.fillRect(x1, by, Math.min(w, xd(td) + DW - x1), bh); ctx.restore(); }
        if (late) { ctx.strokeStyle = C.bad; ctx.lineWidth = 1.3; rr(ctx, x1 + .6, by + .6, w - 1.2, bh - 1.2, 3); ctx.stroke(); }
        if (t.due) { ctx.fillStyle = late ? C.bad : C.ink2; ctx.font = '10px ' + FONT; const lx = x1 + w + 4; if (lx + 30 < PW - M) { ctx.textAlign = 'left'; ctx.fillText(A.md(t.due), lx, y + RH / 2); } } }
      if (!(thin && row.k === 'x')) hline(ctx, M, PW - M, y + RH, C.line, .8); });
    const lineAt = (d, col, w, dash) => { if (d < min || d > max) return; vline(ctx, X0 + A.diff(d, min) * DW + DW / 2, bodyTop, yEnd, col, w, dash); };
    lineAt(td, C.acc, 1.6); dls.forEach(v => lineAt(v.d, C.or, 1.2, [4, 3]));
    vline(ctx, X0, hy, yEnd, C.line, 1); ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(M + .5, hy + .5, PW - 2 * M - 1, yEnd - hy - 1);
    const fy = PH - M - FH / 2 + 4; let lx = M; ctx.font = '10.5px ' + FONT; ctx.textAlign = 'left';
    const key = (txt, kind) => {
      if (C.st[kind]) { dot(ctx, lx + 4, fy, kind); lx += 13; }
      else if (kind === 'late') { ctx.fillStyle = C.bads; rr(ctx, lx, fy - 5, 16, 10, 2); ctx.fill(); ctx.strokeStyle = C.bad; ctx.lineWidth = 1.2; rr(ctx, lx + .6, fy - 4.4, 14.8, 8.8, 2); ctx.stroke(); lx += 21; }
      else if (kind === 'today') { ctx.fillStyle = C.acc; ctx.fillRect(lx + 6, fy - 7, 2, 14); lx += 14; }
      else { vline(ctx, lx + 7, fy - 7, fy + 7, C.or, 1.4, [3, 2]); lx += 14; }
      ctx.fillStyle = C.ink2; ctx.fillText(txt, lx, fy); lx += ctx.measureText(txt).width + 14; };
    STATUS.forEach(s => key(s, s)); key('逾期', 'late'); key('今天', 'today'); key('契約交付期限', 'dl');
    ctx.textAlign = 'right'; ctx.fillStyle = C.ink2; ctx.fillText('第 ' + (p + 1) + ' / ' + npg + ' 頁', PW - M, fy);
    pages.push(cv);
  }
  return pages;
}
A.ganttExport = async function (kind) {
  const busy = h('div', { class: 'toast', role: 'status' }, '正在產生甘特圖…'); document.body.append(busy);
  try {
    let pages; try { pages = await ganttPages(); } catch (e) { A.toast(e && e.message === 'nogantt' ? '甘特圖目前沒有可輸出的工項。' : '甘特圖輸出失敗，請稍後再試。'); return; }
    const stamp = today().replace(/-/g, '');
    if (kind === 'pdf') {
      if (!window.jspdf) { try { await A.loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); } catch (_) { A.toast('PDF 元件載入失敗，請改用「列印」，再從列印視窗另存 PDF。'); return; } }
      const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' }), W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
      pages.forEach((c, i) => { if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H); });
      if (!A.downloads) { A.toast('這個檢視無法下載檔案。'); return; }
      try { await A.downloads.save({ filename: '國土通檢_甘特圖_' + stamp + '.pdf', data: pdf.output('arraybuffer') }); } catch (e) { if (!e || e.code !== 'declined') A.toast('下載失敗：' + ((e && e.message) || '')); }
    } else {
      const imgs = pages.map(c => '<img src="' + c.toDataURL('image/jpeg', 0.92) + '" alt="甘特圖">').join('');
      const doc = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>國土通檢｜甘特圖（列印版）</title><style>@page{size:A4 landscape;margin:0}body{margin:0;background:#fff;font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif}img{display:block;width:100%;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}.tip{background:#fff7e0;border:1px solid #e8d49a;padding:6px 10px;margin:8px;border-radius:4px;font-size:13px}@media print{.tip{display:none}}</style></head><body><div class="tip">按 Ctrl＋P（Mac：⌘＋P）列印或另存 PDF；紙張選「橫向」、邊界選「無」。</div>' + imgs + '<scr' + 'ipt>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},400)});</scr' + 'ipt></body></html>';
      const w = window.FB_EMAIL ? window.open('', '_blank') : null;
      if (w) { w.document.open(); w.document.write(doc); w.document.close(); }
      else if (A.downloads) { try { await A.downloads.save({ filename: '國土通檢_甘特圖_列印版_' + stamp + '.html', data: doc }); A.toast('已下載列印版，打開後按 Ctrl＋P。'); } catch (e) { if (!e || e.code !== 'declined') A.toast('下載失敗：' + ((e && e.message) || '')); } }
    }
  } finally { busy.remove(); }
};

/* ---------- 會議紀錄版本：每次修正上傳一版，自動比對改了哪裡 ---------- */
S.minutes = S.minutes || []; S.events = S.events || [];
const MV_LABELS = ['初稿', '修正稿', '定稿', '其他'];
const whoName = uid => (uid && (A.profName(uid) || (uid === S.myUid ? '我' : ''))) || '';
A.loadMinutes = async function (mid) {
  S.minCache = S.minCache || {}; S.minLoading = S.minLoading || {};
  if (S.minLoading[mid]) return; S.minLoading[mid] = true;
  try { S.minCache[mid] = (await A.qWhere('minutes', 'meeting', mid)).sort((a, b) => a.ver - b.ver); }
  catch (e) { S.minCache[mid] = []; S.minErr = true; }
  finally { S.minLoading[mid] = false; }
  A.needProfiles(S.minCache[mid].map(v => v.updatedBy).filter(Boolean));
  if (A.refreshDrawer) A.refreshDrawer();
};
function minutesBox(m) {
  const box = h('div', { class: 'mv' }), list = (S.minCache || {})[m.id], lv = ((m.minutes || {}).latest || {}).ver || 0;
  if (!list || ((list.length ? list[list.length - 1].ver : 0) < lv && (S.minAsk || {})[m.id] !== lv)) { S.minAsk = Object.assign({}, S.minAsk, { [m.id]: lv }); box.append(h('p', { class: 'cap', style: 'margin:0' }, '讀取紀錄版本中…')); setTimeout(() => A.loadMinutes(m.id), 0); }
  else if (S.minErr && !list.length) box.append(h('div', { class: 'rk warn' }, '會議紀錄版本還不能使用，請管理者到 Firebase 更新 Firestore 安全規則（加入 minutes）。'));
  else if (!list.length) box.append(h('p', { class: 'cap', style: 'margin:0' }, '還沒有上傳紀錄。'));
  else [...list].reverse().forEach(v => box.append(h('div', { class: 'mv-r' },
    h('div', { class: 'mv-h' }, h('b', null, '第 ' + v.ver + ' 版'), h('span', { class: 'tag' + (v.label === '定稿' ? ' t-good' : v.label === '初稿' ? ' t-blue' : '') }, v.label || '修正稿'),
      h('small', null, A.md((v.updatedAt || '').slice(0, 10)) + (whoName(v.updatedBy) ? ' ' + whoName(v.updatedBy) : '')),
      h('small', { class: 'mv-st' }, v.ver > 1 && v.stats ? '新增 ' + v.stats.add + '、刪除 ' + v.stats.del + '、修改 ' + v.stats.mod + ' 段' : (v.paras || []).length + ' 段')),
    v.note ? h('div', { class: 'mv-note' }, v.note) : '',
    h('div', { class: 'mv-act' }, v.ver > 1 ? h('button', { class: 'btn sm', type: 'button', onclick: () => A.viewMinutes(m, v.ver, 'diff') }, '看這版改了什麼') : '',
      h('button', { class: 'btn sm', type: 'button', onclick: () => A.viewMinutes(m, v.ver, 'full') }, '看全文'),
      v.path ? h('span', { class: 'mv-path', title: v.path }, v.path) : (v.name ? h('small', { class: 'muted' }, v.name) : '')))));
  if (S.canWrite && !(S.minErr && list && !list.length)) {
    const pick = h('input', { type: 'file', accept: '.docx,.pdf,.txt', style: 'display:none', id: 'mv-file-' + m.id });
    pick.addEventListener('change', async () => { const f = pick.files[0]; pick.value = ''; if (!f) return;
      try { A.toast('讀取中：' + f.name); A.newMinutesVersion(m, await A.extractText(f), f.name); } catch (e) { A.toast((e && e.message) || '讀取失敗，請再試一次。'); } });
    box.append(h('div', { class: 'doc-btns' }, pick, h('button', { class: 'btn sm', type: 'button', onclick: () => pick.click() }, list && list.length ? '上傳新版（Word、PDF）' : '上傳紀錄（Word、PDF）'), h('button', { class: 'btn sm', type: 'button', onclick: () => A.pasteMinutes(m) }, '貼上文字')));
  }
  return box;
}
// 紀錄的貼上、存檔、比對都在「會議紀錄」那一段下面展開；從別頁點來時，先打開那場會議
const mvHost = m => [...document.querySelectorAll('#view .xp.x-meeting .mv')].pop() || (S.drawer && S.drawer.id === m.id ? document.querySelector('#view .xp .xp-f') : null);
A.pasteMinutes = function (m) {
  A.meetSec(m.id, 'min');
  const ta = h('textarea', { class: 'in', rows: 12, id: 'mv-paste', placeholder: '把會議紀錄全文貼在這裡，一段一行' });
  A.sheet('貼上會議紀錄', '', ta, close => [btn('取消', close, 'sm'), btn('下一步', () => { const ps = A.textToParas(ta.value); if (!ps.length) { A.toast('還沒有貼上文字。'); return; } close(); A.newMinutesVersion(m, ps, '貼上文字'); }, 'sm solid')], mvHost(m)); ta.focus({ preventScroll: true });
};
A.newMinutesVersion = async function (m, paras, name) {
  if (!paras || !paras.length) { A.toast('沒有讀到任何文字。'); return; }
  let list = (S.minCache || {})[m.id]; if (!list) { await A.loadMinutes(m.id); list = S.minCache[m.id] || []; }
  const prev = list.length ? list[list.length - 1] : null, ver = prev ? prev.ver + 1 : 1;
  const ops = prev ? A.diffParas(prev.paras || [], paras) : [], st = A.diffStats(ops);
  if (prev && !st.add && !st.del && !st.mod) { A.toast('跟第 ' + prev.ver + ' 版內容完全一樣，不用另存。'); return; }
  const label = h('select', { class: 'in sm', id: 'mv-label', style: 'width:auto' }, MV_LABELS.map(x => h('option', { value: x, selected: x === (prev ? '修正稿' : '初稿') ? true : null }, x)));
  const note = h('textarea', { class: 'in', rows: 3, id: 'mv-note', placeholder: '這版改了什麼（可不填），例如：依國土署 10/20 意見修正決議三' });
  const path = h('input', { class: 'in sm', id: 'mv-path', placeholder: '原始檔的伺服器路徑（可不填），例如 \\\\Chm22\\data\\…' });
  const sum = prev ? '跟第 ' + prev.ver + ' 版比：新增 ' + st.add + ' 段、刪除 ' + st.del + ' 段、修改 ' + st.mod + ' 段' : '共 ' + paras.length + ' 段，存成第 1 版';
  const dbx = h('div', { hidden: true }), body = [h('p', { class: 'rk ' + (prev ? 'warn' : 'ok'), style: 'margin:0' }, sum), A.field('版本', label), A.field('這版說明', note, true), A.field('伺服器路徑', path, true),
    prev ? h('div', null, tx('看修改內容', e => { dbx.hidden = !dbx.hidden; if (!dbx.firstChild) dbx.append(diffBody(ops, true, null)); e.currentTarget.textContent = dbx.hidden ? '看修改內容' : '收起修改內容'; }), dbx) : ''];
  A.sheet('存成第 ' + ver + ' 版', name || '', body, close => [btn('取消', close, 'sm'), btn('存成第 ' + ver + ' 版', async () => {
      const doc = { meeting: m.id, ver, label: label.value, paras, name: name || '', path: path.value.trim(), note: note.value.trim(), stats: st };
      if (JSON.stringify(doc).length > 240000) { A.toast('紀錄太長，存不下；請把附件、附表拿掉再上傳。'); return; }
      const id = m.id + '_v' + ver; if (!(await A.put('minutes', id, doc))) return; close();
      const rec = Object.assign({ id, updatedAt: new Date().toISOString(), updatedBy: S.myUid || null }, doc);
      S.minCache[m.id] = list.concat([rec]); if (A.minAll) A.minAll.push(rec);
      const cur = (A.byId('meetings', m.id) || m).minutes || {};
      await A.patch('meetings', m.id, { minutes: Object.assign({}, cur, { latest: { ver, label: doc.label, at: rec.updatedAt, by: S.myUid || null, stats: st, note: doc.note } }) });
      A.toast('已存成第 ' + ver + ' 版。'); A.refreshDrawer(); }, 'sm solid')], mvHost(m));
};
// 畫出比對結果；onlyChanged＝只列有改的段落
function diffBody(ops, onlyChanged, onEvent) {
  const body = h('div', { class: 'mvw-b' }); let shown = 0;
  ops.forEach(o => { if (onlyChanged && o.t === 'same') return; shown++;
    const txt = o.t === 'del' ? o.a : o.b, el = h('div', { class: 'mvp ' + o.t });
    if (o.t === 'mod') A.diffChars(o.a, o.b).forEach(c => el.append(c.t === 'same' ? document.createTextNode(c.s) : h(c.t === 'add' ? 'ins' : 'del', null, c.s)));
    else el.append(document.createTextNode(txt));
    const tag = { add: '新增', del: '刪除', mod: '修改' }[o.t];
    body.append(h('div', { class: 'mvp-w' + (o.t === 'same' ? '' : ' ch') }, h('span', { class: 'mvp-t ' + o.t }, tag || ''), el,
      onEvent && o.t !== 'del' ? h('button', { class: 'mvp-ev', type: 'button', title: '把這段列入大事紀', onclick: () => onEvent(txt) }, '列入大事紀') : ''));
  });
  if (!shown) body.append(h('div', { class: 'muted', style: 'padding:24px 8px' }, onlyChanged ? '這版沒有修改。' : '沒有內容。'));
  return body;
}
A.viewMinutes = async function (m, ver, mode) {
  if (A.byId('meetings', m.id) && !(S.drawer && S.drawer.kind === 'meeting' && S.drawer.id === m.id)) { A.openDrawer('meeting', m.id); if (!S.drawer || S.drawer.id !== m.id) return; }
  A.meetSec(m.id, 'min');
  let list = (S.minCache || {})[m.id]; if (!list) { await A.loadMinutes(m.id); list = (S.minCache || {})[m.id] || []; }
  const v = list.find(x => x.ver === ver); if (!v) { A.toast('找不到這一版。'); return; }
  const prev = list.filter(x => x.ver < ver).pop(), mt = A.byId('meetings', m.id) || m;
  if (mode === 'diff' && !prev) mode = 'full';
  let only = mode === 'diff';
  const ops = mode === 'diff' ? A.diffParas(prev.paras || [], v.paras || []) : (v.paras || []).map(p => ({ t: 'same', b: p }));
  const onEvent = S.canWrite ? txt => A.addEvent({ date: mt.date || today(), title: txt.slice(0, 60), detail: txt, src: { meeting: m.id, ver, kind: 'minutes' } }) : null;
  const holder = h('div', null, diffBody(ops, only, onEvent)), st = A.diffStats(ops); let shut = null;
  const go = (n, k) => { shut(); A.viewMinutes(m, n, k); };
  const verSel = h('select', { class: 'in sm', id: 'mvw-ver', 'aria-label': '版本' }, list.map(x => h('option', { value: String(x.ver), selected: x.ver === ver ? true : null }, '第 ' + x.ver + ' 版 ' + (x.label || '')))); verSel.addEventListener('change', () => go(Number(verSel.value), mode));
  const onlyChk = h('input', { type: 'checkbox' }); onlyChk.checked = only; onlyChk.addEventListener('change', () => { only = onlyChk.checked; holder.replaceChildren(diffBody(ops, only, onEvent)); });
  const ctl = h('div', { class: 'toolbar' }, list.length > 1 ? verSel : '', prev ? h('div', { class: 'seg' }, [['diff', '看修改'], ['full', '看全文']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { if (k !== mode) go(ver, k); } }, t))) : '',
    mode === 'diff' ? h('label', { class: 'gx-chk' }, onlyChk, '只看有改的段落') : '', h('small', { class: 'muted' }, mode === 'diff' ? '和第 ' + prev.ver + ' 版比：新增 ' + st.add + '、刪除 ' + st.del + '、修改 ' + st.mod + ' 段' : (v.paras || []).length + ' 段'));
  const kids = [ctl, v.note ? h('p', { class: 'mv-note', style: 'margin:0' }, '這版說明：' + v.note) : '', v.path ? h('div', { class: 'mv-path' }, v.path) : '', holder];
  const sheet = A.sheet('第 ' + v.ver + ' 版' + (v.label ? '（' + v.label + '）' : ''), '', kids, close => { shut = close; return [btn('下載這版文字', () => { if (!A.downloads) return; A.downloads.save({ filename: (mt.title || '會議') + '_紀錄第' + v.ver + '版.txt', data: (v.paras || []).join('\r\n') }).catch(() => {}); }, 'sm'), h('span', { class: 'sp' }), btn('收起', close, 'sm')]; }, mvHost(m)); shut = sheet;
};

/* ---------- 大事紀 ---------- */
A.addEvent = async function (d, open) {
  if (S.eventsErr) { A.toast('大事紀還不能使用，請管理者更新 Firestore 安全規則（加入 events）。'); return null; }
  const id = A.newId(); if (!(await A.put('events', id, d))) return null;
  if (open) A.openDrawer('event', id); else A.toast('已列入大事紀。');
  return id;
};
const evSrcText = e => { const mt = e.src && e.src.meeting ? A.byId('meetings', e.src.meeting) : null; return mt ? (mt.title || '會議') + (e.src.ver ? '，紀錄第 ' + e.src.ver + ' 版' : e.src.kind === 'decision' ? '，決議' : '') : ''; };
function eventsTab(frag) {
  if (S.eventsErr) { frag.append(emptyBox('大事紀還不能使用', '請管理者到 Firebase 更新 Firestore 安全規則（加入 events），再重新整理。')); return; }
  const evs = [...(S.events || [])].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  if (!evs.length) { frag.append(emptyBox('還沒有大事紀', '在會議的決議區按「把決議列入大事紀」，或在紀錄比對裡挑重要的段落列入；也可以直接新增。')); return; }
  const groups = {}; evs.forEach(e => { const k = (e.date || '').slice(0, 7) || '未填日期'; (groups[k] = groups[k] || []).push(e); });
  const box = h('div', { class: 'evt' });
  Object.keys(groups).forEach(k => { box.append(h('div', { class: 'evt-m' }, k === '未填日期' ? k : (Number(k.slice(0, 4)) - 1911) + ' 年 ' + Number(k.slice(5, 7)) + ' 月'));
    groups[k].forEach(e => { const src = evSrcText(e); box.append(h('button', { class: 'evt-i', type: 'button', 'data-k': 'event:' + e.id, onclick: () => A.openDrawer('event', e.id) }, h('span', { class: 'evt-d' }, e.date ? A.mdw(e.date) : '未定'),
      h('span', { class: 'evt-c' }, h('b', null, e.title || '（未填標題）', editDot('event:' + e.id)), e.detail && e.detail !== e.title ? h('small', null, e.detail) : '', src ? h('em', null, '出處：' + src) : ''))); }); });
  frag.append(h('section', { class: 'bz' }, box));
}
A.drawers.event = function (id) {
  const e = A.byId('events', id); if (!e) return null; const up = d => A.patch('events', id, d);
  const mt = e.src && e.src.meeting ? A.byId('meetings', e.src.meeting) : null;
  return { title: e.title || '大事紀', actions: delBtn('events', id, '大事紀'), body: [xp2([
    h('div', { class: 'fgrid' }, A.field('日期', A.inp(e.date, v => up({ date: v }), { type: 'date', id: 'e-date' })), A.field('出處', mt ? h('div', { class: 'tg' }, tx(mt.title || '會議', () => A.openDrawer('meeting', mt.id)), e.src.ver ? tx('紀錄第 ' + e.src.ver + ' 版', () => A.viewMinutes(mt, e.src.ver, 'full')) : '') : h('span', { class: 'muted' }, '手動新增'))),
    A.field('標題', A.inp(e.title, v => up({ title: v }), { id: 'e-title', ph: '一句話寫出這件事' }), true), logLine(e)],
    [A.field('內容', A.inp(e.detail, v => up({ detail: v }), { multi: true, id: 'e-detail', ph: '背景、決定了什麼、後續怎麼做' }), true)])] };
};
A.eventsDoc = async function () {
  const evs = [...(S.events || [])].sort((a, b) => ((a.date || '9') < (b.date || '9') ? -1 : 1));
  if (!evs.length) { A.toast('還沒有大事紀。'); return; }
  const rows = [['日期', '事件', '說明', '出處']].concat(evs.map(e => [{ t: e.date ? A.roc(e.date) : '', align: 'center' }, e.title || '', e.detail && e.detail !== e.title ? e.detail : '', evSrcText(e)]));
  const x = A.docx.para('「' + PROJ_NAME + '」大事紀', { b: true, sz: 16, align: 'center', after: 240 }) + A.docx.tbl([1300, 2900, 3738, 1700], rows, { header: true, sz: 12 });
  await A.makeDocx('大事紀_' + today().replace(/-/g, '') + '.docx', x, { sz: 12 });
};

/* ---------- 工作會議資料產生器：議程（Word）、進度簡報（PowerPoint） ---------- */
const sameKind = (x, m) => !m.type || x.type === m.type;
A.progressData = function (m) {
  const to = m.date || today();
  const pm = S.meetings.filter(x => x.id !== m.id && x.date && x.date < to && sameKind(x, m)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const nm = S.meetings.filter(x => x.id !== m.id && x.date && x.date > to && sameKind(x, m)).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const from = pm ? pm.date : A.addDays(to, -30), until = nm ? nm.date : A.addDays(to, 30);
  const inR = (d, a, b) => !!d && d > a && d <= b, byDue = (a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1);
  const done = A.ours().filter(t => t.status === '完成' && (inR(t.due, from, to) || inR((t.updatedAt || '').slice(0, 10), from, to))).sort(byDue);
  const late = A.ours().filter(t => t.status !== '完成' && t.due && t.due < to).sort(byDue);
  const doing = A.ours().filter(t => ['進行中', '待確認'].includes(t.status) && !(t.due && t.due < to)).sort(byDue);
  const next = A.ours().filter(t => t.status !== '完成' && ((t.start && t.start > to && t.start <= until) || (t.due && t.due > to && t.due <= until))).sort(byDue);
  const decs = pm ? ((pm.minutes || {}).decisions || []).filter(d => d.text) : [];
  const issues = (m.issues || []).map(n => S.issues.find(i => Number(i.no) === Number(n))).filter(Boolean);
  const rd = { total: ckI().length, done: ckI().filter(i => DONE_ST.includes(i.status)).length, reading: ckI().filter(i => i.status === '閱讀中').length };
  const dl = S.project.startDate ? A.deliverables().map(d => ({ n: d.name, d: A.delivDue(d) })).filter(x => x.d >= to)[0] : null;
  return { pm, nm, from, to, until, done, doing, late, next, decs, issues, rd, dl };
};
const decState = d => (d.done ? '已辦結' : d.due && d.due < today() ? '逾期' : '辦理中');
const owners = t => (t.owners || []).map(A.pname).filter(Boolean).join('、');
A.agendaXml = function (m) {
  const P = A.docx.para, D = A.progressData(m), T = m.title || '會議';
  const L = (k, v) => P(k + (v || ''), { left: 560, hanging: 560, after: 80 });
  const S2 = (i, t) => P('（' + cnN(i) + '）' + t, { left: 1400, hanging: 840, after: 60 });
  const lst = (arr, f, max) => arr.slice(0, max).map(f).join('、') + (arr.length > max ? ' 等 ' + arr.length + ' 項' : '');
  let x = P(T + '　議程', { b: true, sz: 18, align: 'center', after: 200 });
  x += P('時間：' + rocLong(m.date) + (m.time ? '　' + m.time : ''), { sz: 12, after: 0 }) + P('地點：' + (m.place || ''), { sz: 12, after: 0 }) + P('主持人：' + (m.chair || ''), { sz: 12, after: 200 });
  x += L('一、主席致詞', '');
  x += L('二、上次會議決議辦理情形', D.pm ? '（' + (D.pm.title || '上次會議') + '，' + A.roc(D.pm.date) + '）' : '（本次為第一次會議）');
  if (D.decs.length) x += A.docx.tbl([700, 4300, 1400, 3238], [['編號', '決議事項', '負責', '辦理情形']].concat(D.decs.map((d, i) => [{ t: String(i + 1), align: 'center' }, d.text, { t: A.pname(d.owner) || '', align: 'center' }, d.prog ? { t: d.prog + '（' + decState(d) + '）', align: 'left' } : { t: decState(d) + (d.due ? '（' + A.md(d.due) + '）' : ''), align: 'center' }])), { header: true, sz: 12 });
  x += L('三、工作進度報告', '（' + A.md(D.from) + '–' + A.md(D.to) + '）');
  x += S2(0, '本期完成 ' + D.done.length + ' 項' + (D.done.length ? '：' + lst(D.done, t => t.title, 8) : '。'));
  x += S2(1, '進行中 ' + D.doing.length + ' 項、逾期 ' + D.late.length + ' 項' + (D.late.length ? '；逾期：' + lst(D.late, t => t.title + '（' + A.md(t.due) + '）', 6) : '。'));
  x += S2(2, '下階段（至 ' + A.md(D.until) + '）預定 ' + D.next.length + ' 項' + (D.next.length ? '：' + lst(D.next, t => t.title, 8) : '。'));
  x += S2(3, '議題導讀：' + D.rd.total + ' 題中已完成 ' + D.rd.done + ' 題、閱讀中 ' + D.rd.reading + ' 題。');
  if (D.dl) x += S2(4, '下一個交付：' + D.dl.n + '，期限 ' + A.roc(D.dl.d) + '（剩 ' + A.diff(D.dl.d, D.to) + ' 天）。');
  x += L('四、討論事項', D.issues.length ? '' : '（待補）');
  D.issues.forEach((i, k) => { x += S2(k, '議題 ' + i.no + (i.name ? '：' + i.name : '')); });
  x += L('五、臨時動議', '') + L('六、散會', '');
  return x;
};
const PPTXJS = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
A.progressPpt = async function (m) {
  if (!A.downloads) { A.toast('這個檢視無法下載檔案。'); return; }
  try { await A.loadScript(PPTXJS); } catch (_) { A.toast('簡報產生工具載入失敗，請確認網路後再試。'); return; }
  const P = new window.PptxGenJS(); P.layout = 'LAYOUT_WIDE';
  const F = '微軟正黑體', INK = '24231F', MUTE = '6B675E', TEAL = '2F9E8B', LINE = 'DCD6CA', BAD = 'B4413A', SOFT = 'F4F1EA';
  const D = A.progressData(m), T = m.title || '工作會議'; let pageNo = 1;
  const base = title => { const s = P.addSlide(); s.background = { color: 'FFFFFF' };
    s.addShape(P.ShapeType.rect, { x: 0.5, y: 0.42, w: 0.09, h: 0.56, fill: { color: TEAL }, line: { color: TEAL } });
    s.addText(title, { x: 0.72, y: 0.34, w: 11.6, h: 0.72, fontFace: F, fontSize: 26, bold: true, color: INK, valign: 'middle', margin: 0 });
    s.addShape(P.ShapeType.line, { x: 0.5, y: 1.18, w: 12.33, h: 0, line: { color: LINE, width: 1 } });
    pageNo++; s.addText(String(pageNo), { x: 11.93, y: 6.88, w: 0.9, h: 0.42, fontFace: F, fontSize: 16, bold: true, color: TEAL, align: 'right', margin: 0 });
    s.addText(PROJ_NAME + '｜' + T, { x: 0.5, y: 6.9, w: 10, h: 0.4, fontFace: F, fontSize: 11, color: MUTE, margin: 0 });
    return s; };
  const cellRows = (head, rows) => [head.map(t => ({ text: t, options: { bold: true, fill: { color: SOFT }, color: INK, align: 'center' } }))].concat(rows.map(r => r.map(c => (c && typeof c === 'object') ? c : { text: String(c == null ? '' : c) })));
  const tableSlides = (title, head, rows, colW, per, empty) => {
    if (!rows.length) { const s = base(title); s.addText(empty, { x: 0.72, y: 1.6, w: 11.8, h: 0.6, fontFace: F, fontSize: 18, color: MUTE }); return; }
    for (let i = 0; i < rows.length; i += per) { const n = Math.ceil(rows.length / per), s = base(title + (n > 1 ? '（' + (i / per + 1) + '/' + n + '）' : ''));
      s.addTable(cellRows(head, rows.slice(i, i + per)), { x: 0.5, y: 1.45, w: 12.33, colW, fontFace: F, fontSize: 14, color: INK, border: { type: 'solid', pt: 0.75, color: LINE }, valign: 'middle', margin: 0.06, rowH: 0.44 }); } };
  // 封面
  const c = P.addSlide(); c.background = { color: 'FFFFFF' };
  c.addShape(P.ShapeType.rect, { x: 0, y: 0, w: 0.28, h: 7.5, fill: { color: TEAL }, line: { color: TEAL } });
  c.addText(PROJ_NAME, { x: 1.0, y: 1.9, w: 11.3, h: 0.6, fontFace: F, fontSize: 20, color: MUTE, margin: 0 });
  c.addText(T, { x: 1.0, y: 2.55, w: 11.3, h: 1.2, fontFace: F, fontSize: 40, bold: true, color: INK, margin: 0 });
  c.addText('工作進度報告', { x: 1.0, y: 3.8, w: 11.3, h: 0.6, fontFace: F, fontSize: 24, color: TEAL, margin: 0 });
  c.addText(rocLong(m.date).replace(/（.*$/, '') + (m.place ? '　' + m.place : ''), { x: 1.0, y: 5.4, w: 11.3, h: 0.5, fontFace: F, fontSize: 16, color: MUTE, margin: 0 });
  // 大綱
  const toc = base('報告大綱');
  ['上次會議決議辦理情形', '工作進度總覽', '本期完成工項', '進行中與逾期工項', '下階段工作', '議題導讀進度', '討論事項'].forEach((t, i) => {
    toc.addText(cnN(i) + '、' + t, { x: 1.2, y: 1.6 + i * 0.66, w: 10.5, h: 0.55, fontFace: F, fontSize: 20, color: INK, margin: 0 }); });
  // 上次決議
  tableSlides('上次會議決議辦理情形' + (D.pm ? '（' + A.md(D.pm.date) + '）' : ''), ['編號', '決議事項', '負責', '期限', '辦理情形'],
    D.decs.map((d, i) => [{ text: String(i + 1), options: { align: 'center' } }, d.text, { text: A.pname(d.owner) || '', options: { align: 'center' } }, { text: d.due ? A.md(d.due) : '', options: { align: 'center' } }, { text: d.prog ? decState(d) + '：' + d.prog : decState(d), options: { align: d.prog ? 'left' : 'center', color: d.done ? TEAL : d.due && d.due < today() ? BAD : INK, bold: !d.prog } }]),
    [0.7, 5.6, 1.4, 1.2, 3.43], 9, D.pm ? '上次會議沒有登錄決議。' : '本次為第一次會議，沒有上次決議。');
  // 進度總覽
  const ov = base('工作進度總覽（' + A.md(D.from) + '–' + A.md(D.to) + '）');
  [['本期完成', D.done.length, TEAL], ['進行中', D.doing.length, INK], ['逾期', D.late.length, D.late.length ? BAD : INK], ['下階段預定', D.next.length, INK]].forEach(([k, v, col], i) => {
    const x = 0.5 + i * 3.13; ov.addShape(P.ShapeType.roundRect, { x, y: 1.6, w: 2.9, h: 1.9, fill: { color: SOFT }, line: { color: LINE, width: 1 }, rectRadius: 0.12 });
    ov.addText(k, { x: x + 0.25, y: 1.75, w: 2.4, h: 0.45, fontFace: F, fontSize: 16, color: MUTE, margin: 0 });
    ov.addText(String(v) + ' 項', { x: x + 0.25, y: 2.3, w: 2.4, h: 0.95, fontFace: F, fontSize: 40, bold: true, color: col, margin: 0 }); });
  const lines = ['議題導讀：' + D.rd.total + ' 題中已完成 ' + D.rd.done + ' 題、閱讀中 ' + D.rd.reading + ' 題。'];
  if (D.dl) lines.push('下一個交付：' + D.dl.n + '，期限 ' + A.roc(D.dl.d) + '，剩 ' + A.diff(D.dl.d, D.to) + ' 天。');
  if (D.nm) lines.push('下次會議：' + (D.nm.title || '') + '（' + A.mdw(D.nm.date) + '）。');
  ov.addText(lines.map(t => ({ text: t, options: { bullet: true, breakLine: true } })), { x: 0.72, y: 4.0, w: 11.8, h: 2.4, fontFace: F, fontSize: 18, color: INK, valign: 'top', paraSpaceAfter: 8, align: 'justify' });
  const trow = (t, extra) => [t.title || '', { text: owners(t), options: { align: 'center' } }].concat(extra);
  tableSlides('本期完成工項', ['工項', '負責', '期限'], D.done.map(t => trow(t, [{ text: t.due ? A.md(t.due) : '', options: { align: 'center' } }])), [8.33, 2.4, 1.6], 10, '本期沒有完成的工項。');
  tableSlides('進行中與逾期工項', ['工項', '負責', '期限', '狀態'], D.late.concat(D.doing).map(t => trow(t, [{ text: t.due ? A.md(t.due) : '', options: { align: 'center' } }, { text: t.due && t.due < D.to ? '逾期' : t.status || '', options: { align: 'center', bold: true, color: t.due && t.due < D.to ? BAD : INK } }])), [7.13, 2.4, 1.4, 1.4], 10, '目前沒有進行中或逾期的工項。');
  tableSlides('下階段工作（至 ' + A.md(D.until) + '）', ['工項', '負責', '期程'], D.next.map(t => trow(t, [{ text: (t.start ? A.md(t.start) + '–' : '') + (t.due ? A.md(t.due) : ''), options: { align: 'center' } }])), [7.93, 2.4, 2.0], 10, '下階段沒有排定的工項。');
  const al = A.allocation();
  tableSlides('議題導讀進度', ['導讀人', '分配題數', '已完成', '議題'], al.map(x => [{ text: x.p.name, options: { align: 'center' } }, { text: String(x.n), options: { align: 'center' } }, { text: String(x.done), options: { align: 'center' } }, x.iss.map(i => i.no).join('、')]), [2.2, 1.8, 1.8, 6.53], 10, '還沒有分配導讀人。');
  const ds = base('討論事項');
  if (D.issues.length) D.issues.forEach((i, k) => ds.addText(cnN(k) + '、議題 ' + i.no + (i.name ? '：' + i.name : ''), { x: 0.9, y: 1.6 + k * 0.7, w: 11.6, h: 0.6, fontFace: F, fontSize: 20, color: INK, margin: 0 }));
  else ds.addText('（待補：在會議裡標上要討論的議題，這頁會自動列出）', { x: 0.9, y: 1.6, w: 11.6, h: 0.6, fontFace: F, fontSize: 18, color: MUTE, margin: 0 });
  const blob = await P.write({ outputType: 'blob' });
  const fn = (m.date ? m.date.replace(/-/g, '') + '_' : '') + T.replace(/[\\/:*?"<>|]/g, '_') + '_進度簡報.pptx';
  try { await A.downloads.save({ filename: fn, data: blob }); } catch (e) { if (!e || e.code !== 'declined') A.toast('下載失敗：' + ((e && e.message) || '')); }
};

/* ---------- 審查意見：排序、匯入（Word 表格／PDF／貼上文字 → 逐條） ---------- */
const REPORTS = ['工作計畫書', '期中報告', '期末報告', '總結報告'];
const reviewsOf = rp => S.reviews.filter(r => (r.report || '工作計畫書') === rp).sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0) || (a.id < b.id ? -1 : 1));
// 新增或匯入時預設的報告：送審中的那一期，沒有就是還沒核定的第一期
const curReport = () => { const dl = A.deliverables(); const d = dl.filter(x => A.delivStatus(x) === '已提送').pop() || dl.find(x => A.delivStatus(x) !== '已核定') || dl[0]; return d && REPORTS.includes(d.name) ? d.name : '工作計畫書'; };
const NUM_HEAD = /^\s*(?:[（(]\s*[一二三四五六七八九十百0-9０-９]+\s*[）)]|[一二三四五六七八九十百]+\s*[、.．]|[0-9０-９]+\s*[.、．)）](?![0-9０-９])|[①-⑳])\s*/;
const stripNo = s => String(s || '').replace(NUM_HEAD, '').trim();
const WHO_P = /委員|教授|老師|代表|主委|主任|顧問|主席|處長|局長|署長|科長|組長|司長|執行秘書/;
const WHO_ORG = /(署|部|局|處|組|科|室|中心|府|公所|會|單位|大學|研究院)$/;
const NOT_REVIEW = /^(結論|決議|主席(結論|裁示|致詞)|裁示|散會|臨時動議)/;
const META = /^(主旨|說明|受文者|發文日期|發文字號|速別|密等|附件|正本|副本|檔號|保存年限|開會事由|開會時間|開會地點|會議時間|會議地點|時間|地點|主持人|出席|列席|紀錄|記錄)\s*[：:]/;
const INLINE_WHO = /^((?:[（(]?[一二三四五六七八九十0-9０-９]+[）)、.．]\s*)?[^：:，。；、\s]{1,16}?(?:委員|教授|老師|代表|主任|組長|科長|處長|局長|署長|司長|主委|署|局|處|組|府|公所|學會|協會)[^：:，。；、\s（(]{0,4})(?:[（(][^）)]{1,12}[）)])?\s*[：:]\s*(.+)$/;
// 一行是不是「委員／單位」標題：短、沒有句讀，而且像人名職稱或機關名稱（或以冒號結尾）
const whoOf = s => {
  const raw = stripNo(s), colon = /[：:]\s*$/.test(raw), t = raw.replace(/[：:]\s*$/, '').trim();
  if (!t || t.length > 24 || /[。；，,;？?！!]/.test(t)) return null;
  return WHO_P.test(t) || WHO_ORG.test(t) || colon ? t : null;
};
// 條列文字 → 意見：「一、王委員」這類標題換人，「（一）」「1.」開新的一條，沒有編號的行接在上一條後面
A.parseReviewText = function (paras) {
  const items = []; let who = '', cur = null, skip = false;
  const push = t => { cur = { who, op: t, resp: '', pages: '', on: !skip }; items.push(cur); };
  (paras || []).forEach(raw => {
    const s = String(raw || '').trim(); if (!s) return;
    if (META.test(stripNo(s))) { cur = null; return; }
    const il = s.match(INLINE_WHO);
    if (il) { const w0 = stripNo(il[1]); if ((WHO_P.test(w0) || WHO_ORG.test(w0)) && !/有關|關於|建議|是否|部分|方面|請|應/.test(w0)) { who = w0; skip = NOT_REVIEW.test(who); push(stripNo(il[2])); return; } }
    const w = whoOf(s);
    if (w) { who = w; skip = NOT_REVIEW.test(w); cur = null; return; }
    if (NUM_HEAD.test(s) || !cur) { const t = stripNo(s); if (t) push(t); return; }
    cur.op += (/[A-Za-z0-9]$/.test(cur.op) && /^[A-Za-z0-9]/.test(s) ? ' ' : '') + s;
  });
  return items.filter(x => x.op.length >= 2);
};
// Word 表格 → 意見：表頭找「意見」欄（另找委員、回應、頁次欄）；只有一格的列當作委員或單位標題
A.parseReviewTables = function (tables) {
  const items = []; let map = null;
  const clean = s => String(s || '').replace(/\s/g, '');
  const find = (cells, re, not) => { const c = cells.find(x => re.test(clean(x.t)) && !(not && not.test(clean(x.t)))); return c ? c.col : -1; };
  (tables || []).forEach(rows => {
    let start = 0;
    for (let r = 0; r < Math.min(3, rows.length); r++) {
      const cells = rows[r], op = find(cells, /意見/, /回應|回復|回覆|辦理|處理|說明/);
      if (op >= 0) { map = { op, who: find(cells, /委員|單位|機關|發言|審查人|姓名/, /意見/), resp: find(cells, /回應|回復|回覆|辦理情形|處理情形|說明/), pages: find(cells, /頁/) }; start = r + 1; break; }
    }
    if (!map) return;
    let who = '';
    rows.slice(start).forEach(cells => {
      const at = col => { if (col < 0) return ''; const c = cells.find(x => x.col <= col && col < x.col + (x.span || 1)); return c ? c.t : ''; };
      const filled = cells.filter(c => c.t); if (!filled.length) return;
      const op = at(map.op);
      if (filled.length === 1 && ((filled[0].span || 1) > 1 || !op)) { const t = stripNo(filled[0].t.split('\n')[0]).replace(/[：:]\s*$/, ''); if (t && t.length <= 30) { who = t; return; } }
      if (!op) return;
      const w = map.who >= 0 && map.who !== map.op ? stripNo(at(map.who)).replace(/[：:]\s*$/, '') : '';
      items.push({ who: w || who, op: stripNo(op), resp: at(map.resp), pages: at(map.pages), on: true });
    });
  });
  return items;
};
const nrm = s => String(s || '').replace(/[ 　]/g, ' ').replace(/[ \t]+/g, ' ').trim();
A.importReviews = function () {
  if (!S.canWrite) { A.toast('你目前只有檢視權限。'); return; }
  let rp = curReport(), items = [], src = '';
  const holder = h('div'), footBox = h('div', { style: 'display:contents' });
  const pick = h('input', { type: 'file', accept: '.docx,.pdf,.txt', style: 'display:none', id: 'ri-file' });
  const ta = h('textarea', { class: 'in', rows: 9, id: 'ri-paste', placeholder: '把審查意見貼在這裡：可以直接從 Word 表格複製，或貼上「一、王委員」「（一）……」這類條列文字' });
  const repSel = h('select', { class: 'in sm', id: 'ri-rep', style: 'width:auto' }, REPORTS.map(x => h('option', { value: x, selected: x === rp ? true : null }, x)));
  const kk = s => String(s || '').replace(/[\s　、，。；：:,.;（）()「」]/g, '');
  const markDup = () => { const have = new Set(reviewsOf(rp).map(r => kk(r.opinion))); items.forEach(x => { const d = have.has(kk(x.op)); if (d && !x.dup) x.on = false; x.dup = d; }); };
  repSel.addEventListener('change', () => { rp = repSel.value; if (items.length) { markDup(); drawList(); } });
  const setFoot = btns => footBox.replaceChildren(...btns);
  const close = A.sheet('匯入審查意見', '', holder, () => [pick, footBox], document.querySelector('#view .page-h'));
  const drawSrc = () => {
    holder.replaceChildren(h('div', { class: 'ri-src' }, A.field('匯入到', repSel),
      h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, h('button', { class: 'btn sm', type: 'button', onclick: () => pick.click() }, '選擇檔案（Word、PDF、文字檔）'), h('small', { class: 'muted' }, 'Word 有表格時，依「審查意見」「回應」「頁次」欄讀取')),
      ta, h('p', { class: 'cap', style: 'margin:0' }, '讀完會先列出每一條讓你檢查、修改，確認後才匯入；委員或單位名稱會自動帶入。')));
    setFoot([h('button', { class: 'btn sm', type: 'button', onclick: close }, '取消'), h('button', { class: 'btn sm solid', type: 'button', onclick: () => { if (!ta.value.trim()) { A.toast('還沒有貼上文字。'); return; } src = '貼上的文字'; read(null, ta.value); } }, '讀取貼上的文字')]);
  };
  const read = async (file, text) => {
    let got = [];
    try {
      if (file && /\.docx$/i.test(file.name)) { got = A.parseReviewTables(await A.docxTables(file)); if (!got.length) got = A.parseReviewText(await A.extractText(file)); }
      else if (file) got = A.parseReviewText(await A.extractText(file));
      else {
        const ls = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim());
        if (ls.filter(l => l.includes('\t')).length >= 2) got = A.parseReviewTables([ls.map(l => l.split('\t').map((t, i) => ({ t: nrm(t), span: 1, col: i })))]);
        if (!got.length) got = A.parseReviewText(A.textToParas(text));
      }
    } catch (e) { A.toast((e && e.message) || '讀取失敗'); return; }
    if (!got.length) { A.toast('沒有讀到審查意見，請確認內容，或改用貼上文字。'); return; }
    items = got; markDup(); drawList();
  };
  pick.addEventListener('change', () => { const f = pick.files[0]; pick.value = ''; if (!f) return; src = f.name; A.toast('讀取中：' + f.name); read(f); });
  const drawList = () => {
    const on = items.filter(x => x.on).length, dups = items.filter(x => x.dup).length, order = [];
    items.forEach(x => { if (!order.includes(x.who)) order.push(x.who); });
    const box = h('div', null, h('div', { class: 'rk ' + (dups ? 'warn' : 'ok') }, (src ? src + '：' : '') + '讀到 ' + items.length + ' 條，共 ' + order.length + ' 位委員或單位' + (dups ? '；其中 ' + dups + ' 條清單裡已經有了，預設不匯入' : '') + '。'),
      h('div', { style: 'margin-top:10px' }, A.field('匯入到', repSel)));
    order.forEach(w => {
      const g = items.filter(x => x.who === w), allOn = g.every(x => x.on);
      const wIn = h('input', { class: 'in sm', placeholder: '委員或單位（可不填）' }); wIn.value = w;
      wIn.addEventListener('change', () => { const v = wIn.value.trim(); g.forEach(x => { x.who = v; }); drawList(); });
      const grp = h('div', { class: 'ri-g' }, h('div', { class: 'ri-gh' }, h('button', { class: 'chk' + (allOn ? ' on' : ''), type: 'button', 'aria-label': '整組勾選', onclick: () => { g.forEach(x => { x.on = !allOn; }); drawList(); } }), wIn, h('small', null, g.filter(x => x.on).length + ' / ' + g.length)));
      g.forEach(x => { const t = h('textarea', { class: 'in' }); t.value = x.op; t.addEventListener('change', () => { x.op = t.value; });
        grp.append(h('div', { class: 'ri-i' + (x.on ? '' : ' off') }, h('button', { class: 'chk' + (x.on ? ' on' : ''), type: 'button', 'aria-label': '匯入這一條', onclick: () => { x.on = !x.on; drawList(); } }), t,
          x.dup ? h('em', null, '清單裡已有相同的意見') : x.resp ? h('em', { class: 'm' }, '含回應：' + cut(x.resp, 40)) : '')); });
      box.append(grp);
    });
    holder.replaceChildren(box);
    setFoot([h('button', { class: 'btn sm', type: 'button', onclick: () => { items = []; drawSrc(); } }, '重新選擇'), h('button', { class: 'btn sm solid', type: 'button', onclick: go }, '匯入 ' + on + ' 條')]);
  };
  const go = async () => {
    const sel = items.filter(x => x.on && String(x.op).trim()); if (!sel.length) { A.toast('沒有勾選要匯入的意見。'); return; }
    close(); A.toast('匯入中，共 ' + sel.length + ' 條…');
    let seq = Math.max(0, ...reviewsOf(rp).map(r => Number(r.seq) || 0)), n = 0;
    for (let i = 0; i < sel.length; i += 8) {
      const res = await Promise.all(sel.slice(i, i + 8).map(x => { seq++; const resp = String(x.resp || '').trim();
        return A.put('reviews', A.newId(), { report: rp, who: String(x.who || '').trim(), opinion: String(x.op).trim(), response: resp, pages: String(x.pages || '').trim(), owner: '', status: resp ? '已回應' : '未回應', seq, src: 'import' }); }));
      n += res.filter(Boolean).length;
    }
    S.docTab = 'reviews'; A.go('docs'); A.toast('已匯入 ' + n + ' 條審查意見，記得指定負責人。');
  };
  drawSrc();
};

/* ---------- 決議列管：所有會議的決議集中追蹤 ---------- */
const allDecisions = () => { const out = []; S.meetings.forEach(m => ((m.minutes || {}).decisions || []).forEach((d, i) => { if (d && d.text) out.push({ m, d, i }); }));
  return out.sort((a, b) => { const x = a.m.date || '', y = b.m.date || ''; return x < y ? 1 : x > y ? -1 : a.m.id < b.m.id ? -1 : a.m.id > b.m.id ? 1 : a.i - b.i; }); };
A.allDecisions = allDecisions;
const decSt = d => (d.done ? 'done' : d.due && d.due < today() ? 'late' : 'open');
S.df = { owner: '', st: 'open', type: '' };
const decFiltered = () => { const f = S.df; return allDecisions().filter(x => (!f.owner || x.d.owner === f.owner) && (!f.type || x.m.type === f.type) && (f.st === 'all' || (f.st === 'open' ? !x.d.done : decSt(x.d) === f.st))); };
// 決議存在會議的 minutes.decisions 陣列裡，改一條就把整個陣列寫回去
const patchDec = (m, i, p) => { const mm = A.byId('meetings', m.id) || m, mi = Object.assign({ summary: '', decisions: [], files: [], paths: [] }, mm.minutes || {}), decs = (mi.decisions || []).map(x => Object.assign({}, x)); if (!decs[i]) return null; Object.assign(decs[i], p); return A.patch('meetings', m.id, { minutes: Object.assign({}, mi, { decisions: decs }) }); };
function decisionsView(frag) {
  const f = S.df, all = allDecisions(), list = decFiltered(), td = today();
  if (!all.length) { frag.append(emptyBox('還沒有決議', '開完會後在會議裡新增決議、指定負責人與期限，這裡會集中列出辦理情形。')); return; }
  const nLate = all.filter(x => decSt(x.d) === 'late').length;
  const tb = h('div', { class: 'toolbar' }, A.sel(f.st, [['open', '未辦結'], ['late', '逾期'], ['done', '已辦結'], ['all', '全部']], v => { f.st = v; A.render(); }, { sm: true, id: 'df-st' }), A.sel(f.owner, A.peopleOpts('全部負責人'), v => { f.owner = v; A.render(); }, { sm: true, id: 'df-owner' }),
    A.sel(f.type, [['', '全部會議類型'], ...types().map(t => [t.id, t.name])], v => { f.type = v; A.render(); }, { sm: true, id: 'df-type' }), h('span', { class: 'sp' }), nLate ? h('span', { class: 't-bad' }, '逾期 ' + nLate) : '', h('span', { class: 'pg' }, '辦結', h('b', { 'data-nk': 'dec' }, String(all.filter(x => x.d.done).length)), h('i', null, ' / ' + all.length)));
  tb.querySelectorAll('select').forEach(x => { x.disabled = false; }); frag.append(tb);
  if (!list.length) { frag.append(emptyBox('沒有符合條件的決議', '調整上面的條件看看。')); return; }
  const body = h('tbody'); let lastM = null;
  list.forEach(({ m, d, i }) => {
    if (m !== lastM) { lastM = m; body.append(h('tr', { class: 'grp click', 'data-k': 'meeting:' + m.id, onclick: () => A.openDrawer('meeting', m.id) }, h('td', { colspan: 5 }, (m.date ? A.mdw(m.date) + '　' : '') + (m.title || '會議')))); }
    const s = decSt(d), tk = d.taskId ? A.byId('tasks', d.taskId) : null, key = m.id + '-' + i, k = 'dec:' + m.id + ':' + i;
    body.append(h('tr', { 'data-k': k, 'data-d': d.due || null },
      h('td', { style: 'width:34px' }, h('button', { class: 'chk' + (d.done ? ' on' : ''), type: 'button', disabled: !S.canWrite || null, 'aria-label': '辦結', onclick: e => { if (d.done) { A.fx.mark(k); patchDec(m, i, { done: false, doneAt: '' }); } else finishRow(e, { k, t: cut(d.text, 24), main: ['辦結', () => patchDec(m, i, { done: true, doneAt: td }), () => patchDec(m, i, { done: false, doneAt: '' }), 'dec'] }); } })),
      h('td', { class: 'mm1' }, h('span', { class: 'tt' + (d.done ? ' done-t' : '') }, d.text), tk ? h('small', { class: 'deps' }, '已轉成工項，' + (tk.status || '未開始') + (tk.status === '完成' && !d.done ? '，可以勾辦結' : '')) : ''),
      h('td', { style: 'width:128px' }, A.sel(d.owner || '', A.peopleOpts('未指派'), v => patchDec(m, i, { owner: v }), { sm: true, id: 'dco-' + key })),
      h('td', { style: 'width:120px' }, dueBtn(d.due, v => { A.fx.mark(k); patchDec(m, i, { due: v }); }, d.done), s === 'done' && d.doneAt ? h('small', { class: 'deps' }, A.md(d.doneAt) + ' 辦結') : ''),
      h('td', { class: 'mw', style: 'width:32%' }, A.inp(d.prog, v => patchDec(m, i, { prog: v }), { sm: true, multi: true, ph: '填辦理情形', id: 'dcp-' + key }))));
  });
  frag.append(h('section', { class: 'bz' }, h('div', { class: 'tbl mc dc' }, h('table', null, h('colgroup', null, [0, 1, 2, 3, 4].map(() => h('col'))), h('thead', null, h('tr', null, h('th'), h('th', null, '決議'), h('th', null, '負責'), h('th', null, '期限'), h('th', null, '辦理情形'))), body))));
}
A.decisionsDoc = async function () {
  const list = decFiltered(); if (!list.length) { A.toast('沒有符合條件的決議。'); return; }
  const rows = [['編號', '決議事項', '負責', '期限', '辦理情形']]; let lastM = null, k = 0;
  list.forEach(x => { if (x.m !== lastM) { lastM = x.m; k = 0; rows.push({ span: (x.m.title || '會議') + (x.m.date ? '（' + A.roc(x.m.date) + '）' : '') }); }
    k++; const d = x.d; rows.push([{ t: String(k), align: 'center' }, d.text, { t: A.pname(d.owner) || '', align: 'center' }, { t: d.due ? A.roc(d.due) : '', align: 'center' }, (d.prog ? d.prog + '\n' : '') + '（' + decState(d) + (d.done && d.doneAt ? '，' + A.roc(d.doneAt) : '') + '）']); });
  const x = A.docx.para('「' + PROJ_NAME + '」會議決議事項辦理情形表', { b: true, sz: 16, align: 'center', after: 120 }) + A.docx.para('統計至 ' + rocLong(today()).replace(/（.*$/, ''), { sz: 11, align: 'right', after: 160 }) + A.docx.tbl([700, 3800, 1100, 1200, 2838], rows, { header: true, sz: 12 });
  await A.makeDocx('會議決議辦理情形表_' + today().replace(/-/g, '') + '.docx', x, { sz: 12 });
};
function exportDecisions() {
  A.exportCSV('國土通檢_決議列管', [['會議日期', '會議', '決議事項', '負責', '期限', '辦理情形', '狀態', '辦結日'], ...decFiltered().map(x => [A.roc(x.m.date), x.m.title || '', x.d.text, A.pname(x.d.owner), A.roc(x.d.due), x.d.prog || '', decState(x.d), A.roc(x.d.doneAt)])]);
}

/* ---------- LINE 通知文字：產生後可先修改再複製 ---------- */
const rocNs = d => { const x = A.parse(d); return (x.getFullYear() - 1911) + '年' + (x.getMonth() + 1) + '月' + x.getDate() + '日（星期' + '日一二三四五六'[x.getDay()] + '）'; };
const timeNs = t => { const mm = String(t || '').match(/^(\d{1,2})[:：](\d{2})/); if (!mm) return String(t || ''); const H = Number(mm[1]), M = Number(mm[2]); return (H < 12 ? '上午' : H === 12 ? '中午' : '下午') + (H > 12 ? H - 12 : H) + '時' + (M ? M + '分' : ''); };
const issName = n => { const i = S.issues.find(x => Number(x.no) === Number(n)); return i && i.name ? i.name : ''; };
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
// kind：team＝團隊群組（條列）、owner＝業主群組（連續敘事，不用條列與表情符號）、dec＝會議決議
A.lineMeeting = function (m, kind) {
  const T = m.title || '會議', iss = (m.issues || []).map(Number), steps = A.prep(m);
  if (kind === 'owner') {
    if (!m.date) return '各位長官好，' + T + '的日期確定後再另行通知，謝謝。';
    const st = steps.find(s => /署/.test(s.name) && !s.done && s.due && s.due >= today()), sd = st ? A.parse(st.due) : null;
    return '各位長官好，' + T + '訂於' + rocNs(m.date) + (m.time ? timeNs(m.time) : '') + (m.place ? '於' + m.place : '') + '召開'
      + (iss.length ? '，本次將討論議題' + iss.join('、') : '') + (sd ? '，會議資料將於' + (sd.getMonth() + 1) + '月' + sd.getDate() + '日前提供' : '') + '，敬請撥冗出席，謝謝。';
  }
  if (kind === 'dec') {
    const ds = ((m.minutes || {}).decisions || []).filter(d => d.text);
    return ['【會議決議】' + T + (m.date ? '（' + A.md(m.date) + '）' : '')].concat(ds.map((d, i) => { const tail = [A.pname(d.owner), d.due ? A.md(d.due) + ' 前' : ''].filter(Boolean).join('，'); return (i + 1) + '. ' + d.text + (tail ? '（' + tail + '）' : ''); })).join('\n');
  }
  const out = ['【會議通知】' + T, '時間：' + (m.date ? A.mdw(m.date) + (m.time ? ' ' + m.time : '') : '未定')];
  if (m.place) out.push('地點：' + m.place);
  if (m.chair) out.push('主持人：' + m.chair);
  if (iss.length) { out.push('討論議題：'); iss.forEach(n => out.push('・議題 ' + n + (issName(n) ? ' ' + cut(issName(n), 26) : ''))); }
  const open = steps.filter(s => s.due && !s.done);
  if (open.length && !held(m)) { out.push('會前作業：'); open.forEach(s => out.push('・' + A.md(s.due) + ' ' + s.name + (leftTxt(s.due) ? '（' + leftTxt(s.due) + '）' : ''))); }
  return out.join('\n');
};
// 本週提醒：未來 7 天的會議、會前作業、到期工項、逾期工項、決議、導讀摘要、公文、契約事項
A.lineWeek = function () {
  const td = today(), end = A.addDays(td, 6), byD = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const who = ids => ids.map(A.pname).filter(Boolean).join('、'), late = d => (d < td ? ' 已逾期' : '');
  const ln = (d, t, w) => '・' + A.md(d) + ' ' + t + (w ? '（' + w + '）' : '');
  const ms = S.meetings.filter(m => m.date && m.date >= td && m.date <= end).sort((a, b) => (a.date < b.date ? -1 : 1)).map(m => '・' + A.mdw(m.date) + (m.time ? ' ' + m.time : '') + ' ' + (m.title || '會議') + (m.place ? '（' + m.place + '）' : ''));
  const preps = []; S.meetings.forEach(m => { if (held(m) || !m.date || m.date < td) return; A.prep(m).forEach(s => { if (!s.done && s.due && s.due <= end) preps.push([s.due, ln(s.due, s.name + '｜' + (m.title || '會議')) + late(s.due)]); }); });
  const tasks = A.ours().filter(t => t.status !== '完成' && t.due && t.due >= td && t.due <= end).map(t => [t.due, ln(t.due, t.title, who(t.owners || []))]);
  const lates = A.ours().filter(t => t.status !== '完成' && t.due && t.due < td).map(t => [t.due, ln(t.due, t.title, who(t.owners || [])) + ' 逾期 ' + A.diff(td, t.due) + ' 天']);
  const plan = S.tasks.filter(t => A.isExt(t) && !t.off && t.status !== '完成' && exA(t) && exA(t) <= end && exB(t) >= td).map(t => [exA(t), '・' + exDate(t) + ' ' + exName(t)]);
  const decs = []; S.meetings.forEach(m => ((m.minutes || {}).decisions || []).forEach(d => { if (d.text && !d.done && d.due && d.due <= end) decs.push([d.due, ln(d.due, d.text, A.pname(d.owner)) + late(d.due)]); }));
  const reads = S.issues.filter(i => i.summaryDue && i.summaryDue <= end && !DONE_ST.includes(i.status)).map(i => [i.summaryDue, ln(i.summaryDue, '議題 ' + i.no + ' 導讀摘要', A.pname(i.reader)) + late(i.summaryDue)]);
  const lets = (S.letters || []).filter(l => l.status !== '已辦結' && l.due && l.due <= end).map(l => [l.due, ln(l.due, '公文：' + cut(l.subject || l.no || '', 30), A.pname(l.owner)) + late(l.due)]);
  const dus = (S.duties || []).map(x => [dutyDue(x), x]).filter(([d, x]) => d && d <= end && !dutyDone(x)).map(([d, x]) => [d, ln(d, x.name || '契約事項', A.pname(x.owner)) + late(d)]);
  const out = ['【本週工作提醒】' + A.md(td) + '–' + A.md(end)];
  const add = (title, arr, max) => { if (!arr.length) return; max = max || 12; const a = arr.sort(byD).map(x => x[1]); out.push('', title, ...a.slice(0, max)); if (a.length > max) out.push('・另有 ' + (a.length - max) + ' 項'); };
  if (ms.length) out.push('', '會議', ...ms);
  add('全案期程', plan); add('會前作業', preps); add('到期工項', tasks); add('已逾期工項', lates, 8); add('待辦決議', decs); add('導讀摘要', reads); add('公文期限', lets); add('契約事項', dus);
  if (out.length === 1) out.push('', '未來 7 天沒有排定的會議或到期的工作。');
  return out.join('\n');
};
function lineModal(title, variants) {
  let cur = variants[0];
  const ta = h('textarea', { class: 'in lt-ta', id: 'lt-text' }); ta.value = cur[2]();
  const seg = variants.length > 1 ? h('div', { class: 'seg' }, variants.map(v => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: e => { cur = v; ta.value = v[2](); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, v[1]))) : '';
  A.sheet(title, '文字可以先改，再複製貼到 LINE', [seg, ta], close => [btn('收起', close, 'sm'), btn('複製', () => A.copyText(ta.value, ta).then(ok => { if (ok) { A.toast('已複製，可以貼到 LINE。'); } }), 'sm solid')]);
}
A.lineMeetingModal = function (m) {
  const v = [['team', '團隊群組', () => A.lineMeeting(m, 'team')], ['owner', '業主群組', () => A.lineMeeting(m, 'owner')]];
  if (((m.minutes || {}).decisions || []).some(d => d.text)) { const dv = ['dec', '會議決議', () => A.lineMeeting(m, 'dec')]; if (held(m)) v.unshift(dv); else v.push(dv); }
  lineModal('LINE 通知文字', v);
};
A.lineWeekModal = () => lineModal('本週工作提醒', [['week', '團隊群組', A.lineWeek]]);

/* ---------- 契約應辦事項：報告書、會議自動統計；宣導與紀錄等項目手動填完成數量 ---------- */
const DCATS = ['報告書', '會議', '宣導與紀錄', '其他'];
// 依邀標書整理的預設項目；簽約後請使用者對照契約書修正
const DUTY_SEED = [
  { cat: '宣導與紀錄', name: '文宣品（第 1 項）', qty: 2000, unit: '份', note: '文宣品 2 項，各 2,000 份' },
  { cat: '宣導與紀錄', name: '文宣品（第 2 項）', qty: 2000, unit: '份', note: '文宣品 2 項，各 2,000 份' },
  { cat: '宣導與紀錄', name: '宣導圖卡', qty: 20, unit: '張', note: '至少 20 張' },
  { cat: '宣導與紀錄', name: '大事紀及政策紀錄', qty: 100, unit: '份', note: '印製 100 份' },
  { cat: '宣導與紀錄', name: '紀錄片', qty: 1, unit: '部', note: '' },
  { cat: '報告書', name: '總結報告定稿', qty: 5, unit: '份', note: '總結報告核定後 15 天內提送' },
  { cat: '報告書', name: '成果光碟', qty: 5, unit: '片', note: '隨總結報告定稿提送' }
];
const dutyDue = x => x.due || (x.phase && S.project.startDate ? (d => (d ? A.delivDue(d) : null))(A.deliverables().find(d => d.key === x.phase)) : null);
const dutyDone = x => (Number(x.qty) || 0) > 0 && (Number(x.done) || 0) >= Number(x.qty);
const dState = (done, qty, due) => (qty > 0 && done >= qty ? '已完成' : due && due < today() ? '逾期' : done > 0 ? '進行中' : '未開始');
const dTag = s => h('span', { class: 'tag ' + ({ '已完成': 't-good', '進行中': 't-blue', '審查中': 't-blue', '逾期': 't-bad' }[s] || '') }, s);
const fmtN = n => Number(n || 0).toLocaleString('zh-TW');
A.dutyRows = function () {
  const rows = [], td = today(), end = S.project.startDate ? A.addDays(S.project.startDate, A.totalDays() - 1) : null;
  A.deliverables().forEach(d => { const st = A.delivStatus(d), due = A.delivDue(d);
    rows.push({ auto: 'deliv', cat: '報告書', name: d.name, qty: d.copies || null, unit: d.copies ? '份' : '', doneTxt: st, pct: st === '已核定' ? 1 : st === '已提送' ? 0.5 : 0, due, state: st === '已核定' ? '已完成' : st === '已提送' ? '審查中' : due && due < td ? '逾期' : '未開始', note: d.note || '', seq: -1000 + (Number(d.day) || 0), open: () => A.go('admin') }); });
  types().filter(t => Number(t.quota) > 0).forEach((t, k) => { const ms = S.meetings.filter(m => m.type === t.id), dn = ms.filter(held).length, sc = ms.filter(m => !held(m) && m.date && m.date >= td).length, q = Number(t.quota);
    rows.push({ auto: 'meet', cat: '會議', name: t.name, qty: q, unit: '場', doneTxt: '已開 ' + dn + ' / ' + q + (sc ? '，已排定 ' + sc : ''), pct: Math.min(1, dn / q), due: end, state: dState(dn, q, end), seq: k, open: () => { S.mType = t.id; S.mView = 'list'; A.go('meetings'); } }); });
  (S.duties || []).forEach(x => { const q = Number(x.qty) || 0, dn = Number(x.done) || 0, due = dutyDue(x);
    rows.push({ id: x.id, cat: DCATS.includes(x.cat) ? x.cat : '其他', name: x.name || '（未命名）', qty: q || null, unit: x.unit || '', doneTxt: q ? '完成 ' + fmtN(dn) + ' / ' + fmtN(q) : dn ? '完成 ' + fmtN(dn) : '尚未填寫', pct: q ? Math.min(1, dn / q) : 0, due, state: dState(dn, q, due), owner: x.owner || '', note: x.note || '', evid: x.evid || '', seq: Number(x.seq) || 0, open: () => A.openDrawer('duty', x.id) }); });
  return rows;
};
A.dutyStats = () => { const r = A.dutyRows(); return { total: r.length, done: r.filter(x => x.state === '已完成').length, late: r.filter(x => x.state === '逾期').length }; };
const dutyCats = rows => DCATS.concat([...new Set(rows.map(r => r.cat))].filter(c => !DCATS.includes(c)));
/* 契約：四期各走「提送、核定、請款、撥款」四步；下面是會議場次和宣導、紀錄等成果 */
const PAYST = ['未請款', '已送件', '已核撥'];
const savePay = (k, d) => { const ps = S.project.pays || {}; return PROJ({ pays: Object.assign({}, ps, { [k]: Object.assign({}, ps[k] || {}, d) }) }); };
function delivRow(d, i) {
  const td = today(), st = A.delivStatus(d), due = A.delivDue(d), pay = (S.project.pays || {})[d.key] || {}, ro = !S.isAdmin, amt = Number(S.project.amount) || 0, late = st === '未提送' && due && due < td;
  const okA = st !== '未提送', okB = st === '已核定', okC = pay.status === '已送件' || pay.status === '已核撥', okD = pay.status === '已核撥', cur = [okA, okB, okC, okD].indexOf(false);
  const dt = (v, save) => ro ? h('small', null, v ? A.md(v) : '') : h('button', { type: 'button', title: '填日期', onclick: e => pickDate(e.currentTarget, v, save) }, v ? A.mdw(v) : '填日期');
  const step = (n, name, on, extra, act) => h('div', { class: on ? 'ok' : n === cur ? late && !n ? 'late' : 'now' : '' }, h('i'), h('b', null, name), extra || '', !ro && n === cur && act ? h('button', { class: 'go', type: 'button', onclick: act[1] }, act[0]) : !ro && on && n === (cur < 0 ? 3 : cur - 1) && act ? tx('取消', act[2], 'q') : '');
  const setSt = v => PROJ({ delivStatus: Object.assign({}, S.project.delivStatus, { [d.key]: v }) });
  return h('div', { class: 'dv', 'data-k': 'deliv:' + d.key }, h('div', { class: 'dv-n' }, h('b', null, d.name), h('small', { class: late ? 'r' : null }, due ? A.roc(due) + (okA ? '' : '，' + (late ? lateTxt(due) : '還有 ' + A.diff(due, td) + ' 天')) : '還沒起算'), h('small', null, [d.copies ? d.copies + ' 份' : '', '請款 ' + (d.pay || 0) + '%', amt ? A.money(amt * (d.pay || 0) / 100) + ' 元' : ''].filter(Boolean).join('，')), d.note ? h('small', null, d.note) : ''),
    h('div', null, h('div', { class: 'pw' }, step(0, '提送', okA, '', ['已提送', () => setSt('已提送'), () => setSt('未提送')]), step(1, '核定', okB, '', ['已核定', () => setSt('已核定'), () => setSt('已提送')]),
      step(2, '請款', okC, okC || cur === 2 ? dt(pay.sent, v => savePay(d.key, okC ? { sent: v } : { sent: v, status: '已送件' })) : '', ['已送件', () => savePay(d.key, { status: '已送件', sent: pay.sent || td }), () => savePay(d.key, { status: '未請款' })]),
      step(3, '撥款', okD, okD || cur === 3 ? dt(pay.paid, v => savePay(d.key, okD ? { paid: v } : { paid: v, status: '已核撥' })) : '', ['已撥款', () => savePay(d.key, { status: '已核撥', paid: pay.paid || td }), () => savePay(d.key, { status: '已送件' })])),
      (!ro && okB) || pay.note ? A.inp(pay.note, v => savePay(d.key, { note: v }), { sm: true, ro, ph: '發票號碼、來文文號、備註', id: 'dvn-' + d.key }) : ''));
}
A.pages.contract = function (frag) {
  const w = S.canWrite && !S.dutiesErr;
  frag.append(pageHead('契約', '', [btn('匯出 Word', () => A.dutiesDoc()), btn('匯出 Excel', exportDuties), w ? btn('新增項目', () => A.newDuty()) : '']));
  if (!readyGate(frag)) return;
  if (S.dutiesErr) frag.append(h('div', { class: 'demo-ribbon' }, '自訂項目還不能使用：請管理者到 Firebase 更新 Firestore 安全規則，再重新整理。'));
  const dl = A.deliverables(), pays = S.project.pays || {}, amt = Number(S.project.amount) || 0, got = dl.reduce((a, d) => a + ((pays[d.key] || {}).status === '已核撥' ? Number(d.pay) || 0 : 0), 0), dn = A.dayNo();
  const amtIn = S.isAdmin ? h('label', { class: 'amt' }, '契約總價', A.inp(amt ? String(amt) : '', v => PROJ({ amount: Number(String(v).replace(/[^\d.]/g, '')) || 0 }), { sm: true, ph: '例如 12000000', id: 'p-amount' }), '元') : '';
  frag.append(card(chead('四期報告與請款', (S.project.startDate && dn > 0 ? '履約第 ' + dn + ' 天，共 ' + A.totalDays() + ' 天，' : '') + '已撥款 ' + got + '%' + (amt ? '（' + A.money(amt * got / 100) + ' 元）' : ''), amtIn), h('div', null, dl.map(delivRow))));
  // 和會議類型同名的項目已經由會議頁自動計數，不重複列
  const auto = types().filter(t => Number(t.quota) > 0).map(t => t.name.replace(/\s/g, '')), dup = x => x.cat === '會議' && auto.some(n => x.name.replace(/\s/g, '').includes(n) || n.includes(x.name.replace(/\s/g, '')) || n.slice(0, 2) === x.name.replace(/\s/g, '').slice(0, 2));
  const rows = A.dutyRows().filter(r => !r.auto && !dup(r)), tb = h('tbody');
  dutyCats(rows).forEach(c => { const rs = rows.filter(r => r.cat === c).sort((a, b) => a.seq - b.seq); if (!rs.length) return; tb.append(h('tr', { class: 'grp' }, h('td', { colspan: 5 }, c)));
    rs.forEach(r => tb.append(h('tr', { class: 'click', 'data-k': 'duty:' + r.id, onclick: r.open }, h('td', { class: 'mw' }, h('b', { style: 'font-weight:500' }, r.name), r.note ? h('small', { class: 'deps' }, r.note) : '', r.evid ? h('small', { class: 'deps' }, '佐證：' + r.evid) : ''),
      h('td', null, h('div', { class: 'du-p' }, h('div', { class: 'du-bar' }, h('i', { style: 'width:' + Math.round(r.pct * 100) + '%' })), h('small', null, r.doneTxt + (r.unit ? ' ' + r.unit : '')))), h('td', { class: 'num nw' }, r.due ? A.roc(r.due) : h('span', { class: 'muted' }, '未定')), h('td', { class: 'nw' }, A.pname(r.owner) || h('span', { class: 'muted' }, '未指派')), h('td', { class: 'nw' }, dTag(r.state))))); });
  frag.append(h('div', { class: 'mt2 eq' }, h('div', null, card(chead('契約事項'), rows.length ? h('div', { class: 'tbl mc' }, h('table', null, h('thead', null, h('tr', null, ['項目', '完成', '期限', '負責', '狀態'].map(x => h('th', null, x)))), tb)) : h('div', { class: 'du-seed' }, h('span', null, '還沒有文宣品、圖卡、大事紀、紀錄片等項目。'), w && !(S.duties || []).some(x => DUTY_SEED.some(q => q.name === x.name)) ? btn('帶入邀標書的項目', () => A.seedDuties(), 'sm') : ''))),
    h('div', null, card(chead('會議場次', A.heldCount() + ' / ' + A.quotaTotal(), tx('看會議', () => A.go('meetings'))), meetingMatrix()))));
};
A.drawers.duty = function (id) {
  const x = A.byId('duties', id); if (!x) return null; const up = d => A.patch('duties', id, d);
  const q = Number(x.qty) || 0, dn = Number(x.done) || 0, due = dutyDue(x), ph = A.deliverables().find(d => d.key === x.phase);
  return { title: x.name || '契約事項', actions: delBtn('duties', id, '契約事項'), body: [xp2([
    A.field('項目', A.inp(x.name, v => up({ name: v }), { id: 'du-name', ph: '例如：宣導圖卡' })),
    h('div', { class: 'fgrid' }, A.field('類別', A.sel(DCATS.includes(x.cat) ? x.cat : '其他', DCATS, v => up({ cat: v }), { id: 'du-cat' })), A.field('負責', A.sel(x.owner || '', A.peopleOpts(), v => up({ owner: v }), { id: 'du-owner' })),
      A.field('契約數量', A.inp(x.qty, v => up({ qty: v }), { type: 'number', id: 'du-qty' })), A.field('單位', A.inp(x.unit, v => up({ unit: v }), { id: 'du-unit', ph: '份、張、部、片' })),
      A.field('已完成', A.inp(x.done, v => up({ done: v }), { type: 'number', id: 'du-done' })), A.field('狀態', h('div', null, dTag(dState(dn, q, due)))),
      A.field('對應期別', A.sel(x.phase || '', [['', '（不限）'], ...A.deliverables().map(d => [d.key, d.name])], v => up({ phase: v }), { id: 'du-phase' })), A.field('期限', A.inp(x.due, v => up({ due: v }), { type: 'date', id: 'du-due' }))),
    !x.due && ph && due ? h('p', { class: 'cap', style: 'margin:0' }, '沒填期限時，以' + ph.name + '的期限 ' + A.roc(due) + ' 計算。') : ''],
    [A.field('規格說明', A.inp(x.note, v => up({ note: v }), { multi: true, id: 'du-note', ph: '契約規定的規格、數量、提送方式' }), true),
    A.field('驗收佐證', A.inp(x.evid, v => up({ evid: v }), { multi: true, id: 'du-evid', ph: '成果檔案的伺服器路徑、發文字號、照片存放位置' }), true), logLine(x)])] };
};
A.newDuty = async function () {
  if (S.dutiesErr) { A.toast('契約事項還不能使用，請管理者更新 Firestore 安全規則。'); return; }
  const id = A.newId(), seq = Math.max(0, ...(S.duties || []).map(x => Number(x.seq) || 0)) + 1;
  if (await A.put('duties', id, { cat: '宣導與紀錄', name: '', qty: null, unit: '', done: 0, phase: '', due: '', owner: '', note: '', evid: '', seq })) { A.openDrawer('duty', id); }
};
A.seedDuties = async function () {
  const have = new Set((S.duties || []).map(x => x.name)); let seq = Math.max(0, ...(S.duties || []).map(x => Number(x.seq) || 0)); for (const d of DUTY_SEED) if (!have.has(d.name)) await A.put('duties', A.newId(), Object.assign({ done: 0, phase: '', due: '', owner: '', evid: '' }, d, { seq: ++seq }));
  A.toast('已帶入 ' + DUTY_SEED.length + ' 個項目，數量請對照契約書確認。');
};
A.dutiesDoc = async function () {
  const rows = A.dutyRows(), out = [['編號', '項目', '契約數量', '完成情形', '期限', '狀態']]; let k = 0;
  dutyCats(rows).forEach(c => { const rs = rows.filter(r => r.cat === c).sort((a, b) => a.seq - b.seq); if (!rs.length) return; out.push({ span: c });
    rs.forEach(r => { k++; out.push([{ t: String(k), align: 'center' }, r.name + (r.note ? '\n' + r.note : '') + (r.evid ? '\n佐證：' + r.evid : ''), { t: r.qty ? fmtN(r.qty) + ' ' + r.unit : '—', align: 'center' }, r.doneTxt, { t: r.auto === 'meet' ? '履約期間' : r.due ? A.roc(r.due) : '未定', align: 'center' }, { t: r.state, align: 'center' }]); }); });
  const x = A.docx.para('「' + PROJ_NAME + '」契約應辦事項辦理情形表', { b: true, sz: 16, align: 'center', after: 120 }) + A.docx.para('統計至 ' + rocLong(today()).replace(/（.*$/, ''), { sz: 11, align: 'right', after: 160 }) + A.docx.tbl([700, 3138, 1300, 2200, 1300, 1000], out, { header: true, sz: 12 });
  await A.makeDocx('契約應辦事項辦理情形表_' + today().replace(/-/g, '') + '.docx', x, { sz: 12 });
};
function exportDuties() {
  A.exportCSV('國土通檢_契約應辦事項', [['類別', '項目', '契約數量', '單位', '完成情形', '期限', '負責', '狀態', '規格說明', '驗收佐證'], ...A.dutyRows().map(r => [r.cat, r.name, r.qty || '', r.unit, r.doneTxt, r.auto === 'meet' ? '履約期間' : A.roc(r.due), A.pname(r.owner), r.state, r.note || '', r.evid || ''])]);
}

/* ---------- 草案修訂：全國國土計畫通檢草案 2050 目前版次（動態，見 plEd）的更新對照、資料來源、更新歷程 ---------- */
const PLK = ['議題案更新', '公開統計更新', '圖資更新', '我方研判', '待索取', '機關改制', '署版已修'];
const PLC = { '議題案更新': 'pl-c1', '公開統計更新': 'pl-c2', '圖資更新': 'pl-c3', '我方研判': 'pl-c4', '待索取': 'pl-c5', '機關改制': 'pl-c6', '署版已修': 'pl-c7' };
const PL_METHODS = [
  { name: '數據替換', scope: '第一～三章', text: '原句型保留，只換數字、年份與資料來源；每個數字都能回溯到圖層版本或統計表。' },
  { name: '條文置換', scope: '第四～七章', text: '以成大總結報告表 2.5.1「建議修正方向」及議題 22、23 的內容逐條取代原條文，照成大原文；成大未定案處不自創條文，以橘字寫「待研議」與我方研判方向。' },
  { name: '融會貫通', scope: '僅限銜接', text: '只用於銜接句與章序對調後的交叉引用，例如原文「第七章」改為「第六章」。' }];
const PL_AUTHORS = [
  { kind: '議題案更新', colorName: '綠字', rule: '依議題案（成大先期研究）內容更新，註解寫成大印刷頁與議題' },
  { kind: '公開統計更新', colorName: '紫字', rule: '依公開統計或法規更新，註解寫資料名稱與年版' },
  { kind: '圖資更新', colorName: '藍字', rule: '依本公司現有圖資計算或更新，註解寫圖層與版本' },
  { kind: '我方研判', colorName: '橘字', rule: '成大未定案、待研議之我方補寫，註解寫研判依據' },
  { kind: '待索取', colorName: '黃底黑字', rule: '保留原數字、待函請機關提供，註解寫 D 編號與機關' },
  { kind: '機關改制', colorName: '紫字（舊名刪除線）', rule: '依機關改制日期替換機關名稱' },
  { kind: '署版已修', colorName: '灰字', rule: '國土署承辦提供之草案初稿（署版）相對 107 年版已修改處，註解寫「署版初稿已修」；署方內文紅字為其修改標記，本公司不沿用' }];
const PL_STAT = ['未索取', '已索取', '已收到'];
/* 版次：優先 S.project.planEdition，其次 plan_versions 最後一筆（seq 最大）的 edition 或 ver（v數字），再其次 plan_updates 最大 edition，預設 5 */
function plEd() {
  const p = Number((S.project || {}).planEdition); if (p > 0) return p;
  const vs = [...(S.plan_versions || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0) || (String(a.ver) < String(b.ver) ? -1 : 1)), last = vs[vs.length - 1];
  if (last) { const e = Number(last.edition) || Number((String(last.ver || '').match(/^v(\d+)$/) || [])[1]); if (e > 0) return e; }
  const m = Math.max(0, ...(S.plan_updates || []).map(u => Number(u.edition) || 0)); return m > 0 ? m : 5;
}
const plEdOf = u => Number(u.edition) || 5;
const plEdLabel = () => { const n = plEd(); return '第' + (n >= 1 && n <= 10 ? '一二三四五六七八九十'[n - 1] : n) + '版'; };
const plPage = u => u.pageV ? String(u.pageV) : 'v' + plEdOf(u) + ' p.' + u.pageV5;
const plPrintTxt = u => u.pagePrint ? '印刷 ' + u.pagePrint : '';
const plAll = () => S.plan_updates || [];
const plHidden = () => { const e = plEd(); return plAll().filter(u => plEdOf(u) < e); };
const plU = () => { const e = plEd(), pf = S.pf; return (pf && pf.old) ? plAll() : plAll().filter(u => plEdOf(u) >= e); };
const plTop = u => { const s = String(u.section || '').split('／')[0].trim(); return !s || s === '（未分節）' ? '（本章未分節）' : s; };
const plSecLabel = u => plTop(u) === '（本章未分節）' ? plCh(u.chapter) + ' ' + (u.chapterName || '') : plCh(u.chapter) + ' ' + plTop(u);
const plSub = u => String(u.section || '').split('／').slice(1).join('／');
const plCh = n => '第' + (n <= 10 ? '一二三四五六七八九十'[n - 1] : '十一') + '章';
const META_NEW = /\n?（(?:文字未動|圖片尚未更換|表格結構與數值)[^）]*）/g;
function plRevs(u) { const r = u.reviews || {}; return Object.keys(r).map(k => Object.assign({ uid: k }, r[k])).filter(x => x && (x.ok === true || x.ok === false)); }
const plState = u => { const a = plRevs(u); return a.some(x => x.ok === false) ? 'doubt' : a.length ? 'ok' : ''; };
const plUid = () => S.myUid || ('p:' + (A.meId() || 'me'));
const plMe = () => A.pname(A.meId()) || window.FB_NAME || window.FB_EMAIL || '同仁';
function plPf() {
  if (!S.pf) {
    let tab = 'diff'; try { tab = localStorage.getItem('gt-plt') || 'diff'; } catch (_) {}
    S.pf = { tab, cats: [], ch: '', sec: '', pend: false, doubt: false, unrev: false, old: false, issue: '', src: '', q: '', open: {} };
    if (S.demo) {
      const q = new URLSearchParams(location.search), p = S.pf;
      if (q.get('ptab')) p.tab = q.get('ptab');
      if (q.get('pcat')) p.cats = q.get('pcat').split(',');
      if (q.get('pq')) p.q = q.get('pq');
      if (q.get('pex')) q.get('pex').split(',').forEach(x => { p.open[x === 'all' ? 'all' : 'c' + x] = true; });
      if (q.get('pissue')) p.issue = q.get('pissue');
    }
  }
  return S.pf;
}
const plHasFilter = pf => !!(pf.cats.length || pf.ch || pf.sec || pf.pend || pf.doubt || pf.unrev || pf.issue || pf.src || pf.q.trim());
function plClear() { const pf = plPf(); Object.assign(pf, { cats: [], ch: '', sec: '', pend: false, doubt: false, unrev: false, issue: '', src: '', q: '' }); }
function plSetTab(k) { const pf = plPf(); pf.tab = k; try { localStorage.setItem('gt-plt', k); } catch (_) {} S.drawer = null; A.render(); }
function plFiltered() {
  const pf = plPf(), q = pf.q.trim().toLowerCase();
  return plU().filter(u => (!pf.cats.length || pf.cats.includes(u.kind)) && (!pf.ch || String(u.chapter) === pf.ch) && (!pf.sec || plTop(u) === pf.sec) && (!pf.pend || u.pending) && (!pf.doubt || plState(u) === 'doubt') && (!pf.unrev || !plState(u))
    && (!pf.issue || (u.issues || []).map(Number).includes(Number(pf.issue))) && (!pf.src || (u.srcIds || []).includes(pf.src))
    && (!q || [u.no, u.section, u.oldText, u.newText, u.srcOrg, u.srcName, u.srcNote, u.note].join('\n').toLowerCase().includes(q))).sort((a, b) => (a.seq || 0) - (b.seq || 0));
}
function plStats() {
  const us = plU(), c = {}; PLK.forEach(k => { c[k] = 0; }); us.forEach(u => { if (c[u.kind] != null) c[u.kind]++; });
  return { total: us.length, c, tbd: us.filter(u => u.srcTbd).length, rev: us.filter(u => plRevs(u).length).length, doubt: us.filter(u => plState(u) === 'doubt').length, pend: us.filter(u => u.pending).length };
}
A.planStats = plStats; A.planFiltered = plFiltered; A.planClear = plClear;
A.planIssueCount = n => plU().filter(u => (u.issues || []).map(Number).includes(Number(n))).length;
A.planGoIssue = n => { plClear(); const pf = plPf(); pf.issue = String(n); pf.tab = 'diff'; try { localStorage.setItem('gt-plt', 'diff'); } catch (_) {} A.go('plan'); };
function plGoSrc(id) { plClear(); const pf = plPf(); pf.src = id; pf.tab = 'diff'; try { localStorage.setItem('gt-plt', 'diff'); } catch (_) {} A.go('plan'); }
A.planGoSrc = plGoSrc;
function plShowSrc(id) {
  const pf = plPf(); pf.tab = 'src'; try { localStorage.setItem('gt-plt', 'src'); } catch (_) {}
  if (A.blocked(() => plShowSrc(id))) return; S.drawer = null; A.go('plan', true);
  setTimeout(() => { const el = document.getElementById('src-' + id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('pl-flash'); setTimeout(() => el.classList.remove('pl-flash'), 2200); } }, 80);
}
A.planShowSrc = plShowSrc;
// 從搜尋或通知點進來：把那一處的章節打開、擋住它的篩選清掉
A.planReveal = function (id) {
  const pf = plPf(), u = A.byId('plan_updates', id); pf.tab = 'diff'; if (!u) return 'plan'; if (plEdOf(u) < plEd()) pf.old = true; if (!plFiltered().some(x => x.id === id)) plClear();
  pf.open['c' + u.chapter] = true; pf.open['s' + u.chapter + '|' + plTop(u)] = true; return 'plan';
};

/* 文字標記：刪字用 <del>、新增字用 <ins>；太長時以第一處變動為中心截取 */
function plMark(text, spans, tag, max) {
  text = text || ''; spans = spans || [];
  const segs = []; let last = 0;
  for (let i = 0; i + 1 < spans.length; i += 2) { if (spans[i] > last) segs.push([text.slice(last, spans[i]), 0]); segs.push([text.slice(spans[i], spans[i + 1]), 1]); last = spans[i + 1]; }
  if (last < text.length) segs.push([text.slice(last), 0]);
  let start = 0; if (max && text.length > max) { const first = spans.length ? spans[0] : 0; if (first > max - 50) start = Math.max(0, first - 40); }
  const end = max ? Math.min(text.length, start + max) : text.length, out = []; let pos = 0;
  if (start > 0) out.push('…');
  segs.forEach(([t, ch]) => { const a = pos; pos += t.length; if (pos <= start || a >= end) return; const sub = t.slice(Math.max(0, start - a), Math.min(t.length, end - a)); if (!sub) return; out.push(ch ? h(tag, { class: tag === 'del' ? 'pl-del' : 'pl-ins' }, sub) : sub); });
  if (end < text.length) out.push('…');
  return out;
}
function plOld(u, max) {
  const t = u.oldText || '';
  if (/^（新增）/.test(t) && t.length <= 6) return h('span', { class: 'pl-none' }, '（原文無此段，為新增）');
  return plMark(t, u.delSpans, 'del', max);
}
function plNew(u, max) {
  const t = u.newText || '';
  if (/^（刪除）\s*$/.test(t)) return h('span', { class: 'pl-none' }, '（整段刪除）');
  const metas = t.match(META_NEW) || [], core = t.replace(META_NEW, '');
  if (!core.trim()) return h('span', { class: 'pl-none' }, t.trim());
  return [plMark(core, u.insSpans, 'ins', max), metas.map(m => h('span', { class: 'pl-none' }, '\n' + m.trim()))];
}
const plShortOrg = s => String(s || '').split('；')[0].replace(/（[^）]*）/g, '').trim();
function plSrcName(u) {
  const n = String(u.srcName || '');
  let m = n.match(/表2\.5\.1\s*第[\d、]+列/); if (m) return '成大' + m[0];
  m = n.match(/成大議題\d+/); if (m) return m[0] + (u.kind === '我方研判' ? ' 建議' : '');
  const first = n.split('；')[0];
  m = first.match(/^成大《[^》]*》總結報告[^印]*印刷頁\s*(p\.[\d–、p.]+)/); if (m) return '成大總結報告 ' + m[1].replace(/、p\./g, '、');
  m = first.match(/^[^《「]*[《「][^》」]*[》」]/); return cut(m ? m[0] : first, 34);
}
const plSrcLine = u => [plShortOrg(u.srcOrg), plSrcName(u), (u.srcYear && u.srcYear.length < 28) ? u.srcYear : ''].filter(Boolean);
function plRv(u) { const st = plState(u), n = plRevs(u).length; return h('span', { class: 'pl-rv ' + st, title: st === 'doubt' ? '有人提出疑問' : st === 'ok' ? n + ' 人已審閱' : '尚未審閱' }, st === 'doubt' ? '!' : st === 'ok' ? '✓' : ''); }
const plTagK = k => h('span', { class: 'pl-tag ' + (PLC[k] || '') }, k);

/* ---- 上面那一行：處數與可以按的條件；下面一行是七種來源類別 ---- */
const plGoDiff = () => { const pf = plPf(); if (pf.tab !== 'diff') { pf.tab = 'diff'; try { localStorage.setItem('gt-plt', 'diff'); } catch (_) {} A.render(); } else plRedraw(); };
function plFillTop(box) {
  const st = plStats(), pf = plPf(), tog = (k, t, n) => n || pf[k] ? h('button', { type: 'button', class: 'pl-tg', 'aria-pressed': String(!!pf[k]), title: '只看' + t, onclick: () => { pf[k] = !pf[k]; plGoDiff(); } }, t, h('b', null, String(n))) : '';
  box.replaceChildren(h('div', { class: 'pl-status', role: 'status' }, h('span', null, plEdLabel() + '更新', h('b', null, String(st.total)), '處'), tog('pend', '待確認', st.pend), tog('unrev', '還沒審閱', st.total - st.rev), tog('doubt', '有疑問', st.doubt), st.tbd ? h('span', null, '來源待補', h('b', null, String(st.tbd))) : ''),
    h('div', { class: 'pl-pills' }, PLK.map(k => h('button', { type: 'button', class: 'pl-pill ' + PLC[k], 'aria-pressed': String(pf.cats.includes(k)), title: '只看「' + k + '」，可複選', onclick: () => { pf.cats = pf.cats.includes(k) ? pf.cats.filter(x => x !== k) : pf.cats.concat(k); plGoDiff(); } }, k, h('b', null, String(st.c[k]))))));
}
function plFillFilter(box) {
  const pf = plPf(), us = plU();
  const mk = (opts, val, fn, label) => { const x = h('select', { class: 'in sm', 'aria-label': label }, opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(val) ? true : null }, t))); x.addEventListener('change', () => fn(x.value)); return x; };
  const chs = [...new Set(us.map(u => u.chapter))].sort((a, b) => a - b), chOpts = [['', '全部章']].concat(chs.map(n => [String(n), plCh(n) + ' ' + ((us.find(u => u.chapter === n) || {}).chapterName || '')]));
  const secs = [...new Set(us.filter(u => !pf.ch || String(u.chapter) === pf.ch).map(plTop))], ic2 = {}; us.forEach(u => (u.issues || []).forEach(n => { ic2[n] = (ic2[n] || 0) + 1; }));
  const isOpts = [['', '全部議題']].concat(Object.keys(ic2).map(Number).sort((a, b) => a - b).map(n => [String(n), '議題 ' + n + '（' + ic2[n] + '）']));
  const q = h('input', { class: 'in sm pl-qi', type: 'search', placeholder: '找原文、更新後或來源的字', value: pf.q, 'aria-label': '關鍵字' }); q.addEventListener('input', () => { pf.q = q.value; plRedraw('list'); });
  const srcS = pf.src ? (S.plan_sources || []).find(x => x.id === pf.src) : null, old = h('input', { type: 'checkbox', checked: pf.old ? true : null }); old.addEventListener('change', () => { pf.old = old.checked; plRedraw(); });
  box.replaceChildren(...[mk(chOpts, pf.ch, v => { pf.ch = v; pf.sec = ''; plRedraw(); }, '章'), pf.ch ? mk([['', '全部節']].concat(secs.map(x => [x, x])), pf.sec, v => { pf.sec = v; plRedraw(); }, '節') : '', mk(isOpts, pf.issue, v => { pf.issue = v; plRedraw(); }, '成大議題'), q,
    pf.old || plHidden().length ? h('label', { class: 'pl-ck' }, old, '含舊版') : '', srcS ? tx('來源：' + cut(srcS.name, 26) + ' ×', () => { pf.src = ''; plRedraw(); }) : '', plHasFilter(pf) ? tx('清除條件', () => { plClear(); plRedraw(); }) : '',
    h('span', { class: 'sp' }), h('span', { class: 'muted num', id: 'pl-n' }, ''), tx('全部展開', () => { pf.open = { all: true }; plRedraw('list'); }), tx('全部收合', () => { pf.open = {}; plU().forEach(u => { pf.open['c' + u.chapter] = false; }); plRedraw('list'); })].filter(Boolean));
}
/* ---- 清單（章 → 節 → 列，可收合） ---- */
function plFillList(box) {
  const pf = plPf(), rows = plFiltered(), all = plU().length, filt = plHasFilter(pf);
  const info = document.getElementById('pl-n'); if (info) info.textContent = filt ? '符合 ' + rows.length + ' / ' + all + ' 處' : '';
  if (!rows.length) { box.replaceChildren(h('div', { class: 'empty' }, h('b', null, '沒有符合的更新'), '調整上面的條件，或按「清除條件」。')); return; }
  const byCh = new Map(); rows.forEach(u => { if (!byCh.has(u.chapter)) byCh.set(u.chapter, []); byCh.get(u.chapter).push(u); });
  const chKeys = [...byCh.keys()].sort((a, b) => a - b), tb = h('tbody'), isOpen = (key, def) => (pf.open[key] != null ? pf.open[key] : (pf.open.all || def));
  chKeys.forEach((ch, ci) => {
    const list = byCh.get(ch), key = 'c' + ch, open = isOpen(key, filt || ci === 0), cn = (list[0] || {}).chapterName || '';
    const mini = h('span', { class: 'pl-mini' }, PLK.filter(k => list.some(u => u.kind === k)).map(k => h('span', { class: 'pl-md ' + PLC[k], title: k }, k.slice(0, 2) + ' ' + list.filter(u => u.kind === k).length)));
    tb.append(h('tr', { class: 'grp pl-chr' }, h('td', { colspan: 6 }, h('button', { class: 'pl-hd', type: 'button', 'aria-expanded': String(open), onclick: () => { pf.open[key] = !open; plRedraw('list'); } }, h('i', { class: 'arr' }), h('b', null, plCh(ch) + '　' + cn), h('small', null, list.length + ' 處'), mini))));
    if (!open) return;
    const bySec = new Map(); list.forEach(u => { const s = plTop(u); if (!bySec.has(s)) bySec.set(s, []); bySec.get(s).push(u); });
    bySec.forEach((sl, sec) => {
      const sk = 's' + ch + '|' + sec, so = isOpen(sk, true);
      tb.append(h('tr', { class: 'grp pl-sr' }, h('td', { colspan: 6 }, h('button', { class: 'pl-hd', type: 'button', 'aria-expanded': String(so), onclick: () => { pf.open[sk] = !so; plRedraw('list'); } }, h('i', { class: 'arr' }), h('span', null, sec), h('small', null, sl.length + ' 處')))));
      if (so) sl.forEach(u => tb.append(plRow(u)));
    });
  });
  box.replaceChildren(h('div', { class: 'tbl mc pl-tbl' }, h('table', { class: 'pl-t' },
    h('colgroup', null, [0, 1, 2, 3, 4, 5].map(() => h('col'))),
    h('thead', null, h('tr', null, ['位置', '類別', plEd() >= 6 ? '原文（107 年版或署版）' : '原文（107 年版）', '更新後（v' + plEd() + '）', '來源', '審閱'].map(x => h('th', null, x)))), tb)));
}
function plRow(u) {
  const sub = plSub(u), src = plSrcLine(u), po = String(u.pageOrig || '');
  return h('tr', { class: 'click pl-r ' + (PLC[u.kind] || ''), 'data-k': 'planrow:' + u.id, onclick: () => A.openDrawer('planrow', u.id) },
    h('td', { class: 'pl-pos mm1' }, h('b', null, u.no), editDot('planrow:' + u.id), h('small', null, plPage(u)), plPrintTxt(u) ? h('small', null, plPrintTxt(u)) : '', h('small', null, /^\d/.test(po) ? '原 p.' + po : po.replace(/（.*$/, '')), sub ? h('em', null, sub) : ''),
    h('td', { class: 'pl-k' }, h('div', { class: 'pl-kw' }, plTagK(u.kind), u.pending ? h('span', { class: 'pl-pend', title: '待確認：含待索取、待補、待更新或待確認事項' }, '待確認') : '')),
    h('td', { class: 'pl-txt mw', 'data-l': '原文' }, plOld(u, 160)), h('td', { class: 'pl-txt mw', 'data-l': '更新後' }, plNew(u, 160)),
    h('td', { class: 'pl-src mw', 'data-l': '來源' }, src.map((x, i) => h('span', { class: i === 1 ? 'n' : null }, x))), h('td', { class: 'pl-rvc' }, plRv(u)));
}
function plRedraw(which) {
  const t = document.getElementById('pl-top'), f = document.getElementById('pl-filter'), l = document.getElementById('pl-list');
  if (!l) { A.render(); return; } if (A.blocked(() => plRedraw(which))) return;
  if (which !== 'list') { if (t) plFillTop(t); if (f && !(document.activeElement && f.contains(document.activeElement) && document.activeElement.type === 'search')) plFillFilter(f); }
  plFillList(l); const d = S.drawer; if (d && d.kind === 'planrow') { if (l.querySelector('[data-k="planrow:' + CSS.escape(d.id) + '"]')) A.mountDrawer(l); else { S.drawer = null; A.presence({ rec: null }); } }
}
function plExport() {
  const rows = plFiltered(), out = [['編號', '章', '節', '版本頁', '印刷頁', '原頁', '類別', '原文', '更新後', '來源機關', '來源名稱', '年期', '網址', '口徑', '備註', '待確認', '審閱']];
  rows.forEach(u => out.push([u.no, plCh(u.chapter) + ' ' + u.chapterName, u.section, plPage(u), u.pagePrint, u.pageOrig, u.kind, u.oldText, u.newText, u.srcOrg, u.srcName, u.srcYear, (u.srcUrls || [u.srcUrl]).join(' '), u.srcNote, u.note, u.pending ? '是' : '', plState(u) === 'doubt' ? '有疑問' : plState(u) === 'ok' ? '已審閱' : '']));
  A.exportCSV('國土通檢_草案修訂對照_' + today().replace(/-/g, ''), out);
}

/* ---- 頁面 ---- */
A.pages.plan = function (frag) {
  const pf = plPf();
  frag.append(pageHead('草案修訂', tabBar([['diff', '更新對照'], ['src', '資料來源'], ['hist', '更新歷程']], pf.tab, k => { pf.tab = k; try { localStorage.setItem('gt-plt', k); } catch (_) {} }), pf.tab === 'diff' && plU().length ? btn('匯出 CSV', plExport) : ''));
  if (!readyGate(frag)) return;
  if (S.plan_updatesErr) { frag.append(emptyBox('草案修訂還不能使用', '請管理者到 Firebase 確認 Firestore 安全規則是通用版（成員可讀寫 config、users、presence 以外的集合），再重新整理。')); return; }
  if (!plU().length) { frag.append(emptyBox('草案修訂資料還沒匯入', '管理者到「後台」的「匯入資料」，選最新的「匯入資料_草案修訂_…json」，匯入後這裡就會出現。')); return; }
  if (pf.tab === 'src') { plSourcesView(frag); return; }
  if (pf.tab === 'hist') { plHistView(frag); return; }
  const top = h('div', { id: 'pl-top' }), fl = h('div', { id: 'pl-filter', class: 'pl-fl' }), ls = h('div', { id: 'pl-list' });
  frag.append(h('section', { class: 'bz' }, top, fl, ls)); plFillTop(top); plFillFilter(fl); plFillList(ls); const n = fl.querySelector('#pl-n'); if (n && plHasFilter(pf)) n.textContent = '符合 ' + plFiltered().length + ' / ' + plU().length + ' 處';
};

/* ---- 資料來源 ---- */
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return u; } };
const safeUrl = u => /^https?:\/\//i.test(u) ? u : '';
function plUses(s) { const n = (s.uses || []).length; return n ? h('button', { type: 'button', class: 'tx', onclick: () => plGoSrc(s.id), title: '到「更新對照」只看這個來源用到的條文' }, n + ' 處') : h('span', { class: 'muted' }, '—'); }
function plUrls(s) {
  const us = (s.urls && s.urls.length ? s.urls : (s.url ? [s.url] : [])).filter(safeUrl);
  if (!us.length) return s.group === '公開統計' ? h('span', { class: 'tag t-warn' }, '網址待補') : h('span', { class: 'muted' }, '—');
  return h('span', { class: 'pl-urls' }, us.map(u => h('a', { href: u, target: '_blank', rel: 'noopener', title: u }, hostOf(u))));
}
function plSrcTable(heads, rows) { return h('div', { class: 'tbl mc' }, h('table', { class: 'pl-st' }, h('thead', null, h('tr', null, heads.map(x => h('th', null, x)))), h('tbody', null, rows))); }
function plSourcesView(frag) {
  const ss = S.plan_sources || [];
  if (!ss.length) { frag.append(emptyBox('還沒有來源資料', '匯入檔的 plan_sources 集合會顯示在這裡。')); return; }
  const by = g => ss.filter(s => s.group === g);
  const row = (id, cells) => h('tr', { id: 'src-' + id }, cells);
  const cd = by('成大議題案').sort((a, b) => (a.issue ? Number(a.issue) : 99) - (b.issue ? Number(b.issue) : 99) || (a.id < b.id ? -1 : 1));
  const pfz = plPf(), zero = cd.filter(s => s.issue && !(s.uses || []).length), cdShow = pfz.showZero ? cd : cd.filter(s => !zero.includes(s));
  if (cd.length) frag.append(card(chead('成大議題案', cd.filter(s => s.issue).length + ' 題與表 2.5.1 各列，用在 ' + cd.reduce((a, s) => a + (s.uses || []).length, 0) + ' 處', zero.length ? tx(pfz.showZero ? '收起沒用到的' : '再看沒用到的 ' + zero.length + ' 題', () => { pfz.showZero = !pfz.showZero; A.render(); }) : null),
    plSrcTable(['議題／表列', '報告頁碼', '用在'], cdShow.map(s => { const is = s.issue ? S.issues.find(i => Number(i.no) === Number(s.issue)) : null;
      return row(s.id, [h('td', { class: 'mm1' }, is ? h('button', { type: 'button', class: 'pl-lk2', onclick: () => A.openDrawer('issue', is.id), title: '開啟議題導讀' }, s.name) : s.name), h('td', { class: 'muted num' }, s.year), h('td', null, plUses(s))]); }))));
  const ps = by('公開統計');
  if (ps.length) {
    const orgs = []; ps.forEach(s => { if (!orgs.includes(s.org)) orgs.push(s.org); });
    const trs = [];
    orgs.forEach(o => { trs.push(h('tr', { class: 'grp' }, h('td', { colspan: 4 }, o)));
      ps.filter(s => s.org === o).forEach(s => trs.push(row(s.id, [h('td', { class: 'mm1' }, s.name), h('td', { class: 'num' }, s.year || h('span', { class: 'tag t-warn' }, '年期待補')), h('td', null, plUrls(s)), h('td', null, plUses(s))]))); });
    frag.append(card(chead('公開統計與法規', ps.length + ' 項，網址待補 ' + ps.filter(s => !(s.urls || []).length && !s.url).length + ' 項'), plSrcTable(['資料名稱', '年期／版本', '網址', '用在'], trs)));
  }
  const gs = by('公司圖資');
  if (gs.length) frag.append(card(chead('公司圖資', gs.length + ' 項圖層，ArcGIS Pro 3.1、EPSG:3826'), plSrcTable(['圖層', '版本', '用在'], gs.map(s => row(s.id, [h('td', { class: 'mm1' }, s.name), h('td', { class: 'num' }, s.year || h('span', { class: 'muted' }, '未載版本')), h('td', null, plUses(s))])))));
  const ag = by('機關改制');
  if (ag.length) frag.append(card(chead('機關改制', ag.length + ' 組，舊名刪除線、新名紫字'), plSrcTable(['舊名→新名', '改制日期（民國）', '用在'], ag.map(s => row(s.id, [h('td', { class: 'mm1' }, s.name), h('td', { class: 'num' }, s.year), h('td', null, plUses(s))])))));
  const rq = by('待索取').sort((a, b) => (a.id < b.id ? -1 : 1));
  if (rq.length) {
    const cnt = {}; PL_STAT.forEach(k => { cnt[k] = rq.filter(s => (s.status || '未索取') === k).length; });
    const up = (s, d) => A.patch('plan_sources', s.id, d);
    frag.append(card(chead('待索取資料', PL_STAT.map(k => k + ' ' + cnt[k]).join('，')),
      plSrcTable(['項目', '建議提供機關', '狀態', '負責人', '索取期限', '用在'], rq.map(s => row(s.id, [
        h('td', { class: 'mm1' }, h('b', { class: 'n5' }, s.name), h('small', { class: 'deps' }, cut(s.note, 60))),
        h('td', { style: 'min-width:150px' }, s.org),
        h('td', null, A.sel(s.status || '未索取', PL_STAT, v => up(s, { status: v }), { sm: true, id: 'rs-' + s.id })),
        h('td', null, A.sel(s.owner || '', A.peopleOpts('未指派'), v => up(s, { owner: v }), { sm: true, id: 'ro-' + s.id })),
        h('td', null, A.inp(s.due || '', v => up(s, { due: v }), { sm: true, type: 'date', id: 'rd-' + s.id })),
        h('td', null, plUses(s))])))));
  }
}

/* ---- 更新歷程 ---- */
const cpPath = async p => { try { await navigator.clipboard.writeText(p); A.toast('已複製路徑。'); } catch (_) { A.copyText(p); } };
function plHistView(frag) {
  const vs = [...(S.plan_versions || [])].sort((a, b) => (a.seq || 0) - (b.seq || 0) || (String(a.ver) < String(b.ver) ? -1 : 1)), st = plStats();
  if (!vs.length) frag.append(emptyBox('還沒有版本資料', '匯入檔的 plan_versions 集合會顯示在這裡。'));
  else frag.append(card(chead('各版更新', vs.length + ' 版'), h('div', null, h('div', { class: 'pl-tl' }, vs.map((v, i) => {
    const c = v.counts || {}, last = i === vs.length - 1;
    return h('div', { class: 'pl-v' + (last ? ' cur' : '') }, h('div', { class: 'pl-vd' }, h('b', null, v.ver), h('small', null, v.date)), h('div', { class: 'pl-nd' }),
      h('div', { class: 'pl-vb' }, h('h3', null, v.title, last ? h('span', { class: 'tag t-teal', style: 'margin-left:12px' }, '目前版本') : ''),
        h('p', { class: 'pl-sum' }, v.summary),
        h('div', { class: 'tg' }, c.pages != null ? h('span', null, c.pages + ' 頁' + (c.pagesMarked ? '（含標記 ' + c.pagesMarked + ' 頁）' : '')) : '', c.comments != null ? h('span', null, '註解 ' + c.comments + ' 則') : '', c.revisions != null ? h('span', null, c.revisions ? '追蹤修訂 ' + c.revisions + ' 處' : '字色格式標示，非追蹤修訂') : ''),
        v.checks ? h('p', { class: 'pl-chk' }, v.checks) : '',
        (v.files || []).length ? h('div', { class: 'files', style: 'margin-top:8px' }, v.files.map(f => h('div', { class: 'pl-f' }, h('span', { style: 'min-width:0' }, h('b', null, f.name), h('span', { class: 'mv-path', title: f.path }, f.path)), h('button', { class: 'tx', type: 'button', onclick: () => cpPath(f.path) }, '複製路徑')))) : ''));
  })))));
  const m = (S.plan && S.plan.methods && S.plan.methods.length) ? S.plan.methods : PL_METHODS;
  frag.append(card(chead('三種更新方式'), h('div', { class: 'pl-ms' }, m.map(x => h('div', { class: 'pl-m' }, h('div', null, h('b', null, x.name), x.scope ? h('span', { class: 'tag' }, x.scope) : ''), h('p', null, x.text))))));
  let au = (S.plan && S.plan.authors && S.plan.authors.length) ? S.plan.authors : PL_AUTHORS;
  if (!au.some(a => a.kind === '署版已修')) au = au.concat(PL_AUTHORS.filter(a => a.kind === '署版已修'));
  frag.append(card(chead('字色與修訂作者對照', 'v' + plEd() + ' 的 Word 字色依來源分類，註解作者相同'),
    h('div', { class: 'tbl mc' }, h('table', { class: 'pl-st' }, h('thead', null, h('tr', null, ['字色', '類別（修訂作者）', '用法', '處數'].map(x => h('th', null, x)))),
      h('tbody', null, au.map(a => h('tr', { class: PLC[a.kind] || '' }, h('td', { class: 'mm1' }, h('span', { class: 'pl-sw' + (a.kind === '待索取' ? ' y' : '') }), ' ', a.colorName || ''), h('td', null, plTagK(a.kind)), h('td', null, a.rule),
        h('td', null, h('button', { type: 'button', class: 'tx', title: '只看這一類', onclick: () => { plClear(); plPf().cats = [a.kind]; plSetTab('diff'); } }, (st.c[a.kind] || 0) + ' 處')))))))));
}

/* ---- 單列抽屜 ---- */
async function plSaveReview(u, ok, note) {
  const uid = plUid();
  return A.patch('plan_updates', u.id, { ['reviews.' + uid]: ok === null ? null : { name: plMe(), ok, note: String(note || '').trim(), at: new Date().toISOString() } });
}
A.planReview = plSaveReview;
A.drawers.planrow = function (id) {
  const u = A.byId('plan_updates', id); if (!u) return null;
  const sec = (t, ...kids) => h('div', { class: 'sec' }, h('h4', null, t), ...kids);
  const kv = (k, v) => v ? A.field(k, h('div', { class: 'pl-kv' }, v), true) : '';
  const urls = (u.srcUrls && u.srcUrls.length ? u.srcUrls : (u.srcUrl ? [u.srcUrl] : [])).filter(safeUrl);
  const reasons = u.pending ? (u.srcRemarkW ? [u.srcRemarkW] : String(u.note || '').split(String.fromCharCode(10)).filter(l => /待索取|待補|待更新|待確認|待函請|未取得/.test(l)).map(l => cut(l, 80))) : [];
  const issues = (u.issues || []).map(Number);
  const srcs = (u.srcIds || []).map(sid => (S.plan_sources || []).find(s => s.id === sid)).filter(Boolean).filter(s => s.group !== '成大議題案');
  const uid = plUid(), revs = plRevs(u).sort((a, b) => (a.at || '') < (b.at || '') ? -1 : 1), mine = (u.reviews || {})[uid];
  const ta = h('textarea', { class: 'in', rows: 3, id: 'pl-note', placeholder: '有疑問請寫明問題；同意可以不填' }); ta.value = (mine && mine.note) || '';
  const act = (ok, label) => h('button', { type: 'button', class: 'pl-ob ' + (ok ? 'ok' : 'doubt'), 'aria-pressed': String(!!mine && mine.ok === ok), onclick: async () => { if (!ok && !ta.value.trim()) { A.toast('有疑問請先在上方留言寫明問題。'); ta.focus(); return; } await plSaveReview(u, ok, ta.value); } }, label);
  const rvList = revs.length ? h('div', { class: 'pl-rvs' }, revs.map(r => h('div', { class: 'pl-rvi' }, h('span', { class: 'pl-rv ' + (r.ok ? 'ok' : 'doubt') }, r.ok ? '✓' : '!'), h('div', null, h('b', null, r.name || '同仁'), h('span', { class: 'tag ' + (r.ok ? 't-good' : 't-warn'), style: 'margin-left:10px' }, r.ok ? '同意' : '有疑問'), h('small', null, r.at ? new Date(r.at).toLocaleString('zh-TW', { hour12: false }) : ''), r.note ? h('p', null, r.note) : '')))) : h('p', { class: 'cap', style: 'margin:0' }, '還沒有人審閱這一處。');
  const col = (...k) => h('div', null, ...k.filter(Boolean));
  return { title: u.no + '　' + plSecLabel(u), body: [
    h('div', { class: 'pl-dh' }, h('span', { class: 'pl-posl' }, plSecLabel(u) + (plSub(u) ? '，' + plSub(u) : '')), h('span', { class: 'pl-posl num' }, plPage(u) + (u.pagePrint ? '（印刷 ' + u.pagePrint + '）' : '') + (u.pageOrig ? '，原 p.' + String(u.pageOrig).replace(/（.*$/, '') : '')), editDot('planrow:' + u.id)),
    h('div', { class: 'xp-2' }, col(sec(plEd() >= 6 ? '原文（107 年版或署版）' : '原文（107 年版）', h('div', { class: 'pl-full ' + (PLC[u.kind] || '') }, plOld(u)))), col(sec('更新後（v' + plEdOf(u) + '）', h('div', { class: 'pl-full ' + (PLC[u.kind] || '') }, plNew(u))))),
    h('div', { class: 'xp-2' }, col(sec('來源', kv('機關或出處', u.srcOrgW || u.srcOrg), kv('名稱', u.srcNameW || u.srcName), kv('年期或版本', u.srcYearW || u.srcYear), urls.length ? A.field('網址', h('div', { class: 'pl-urls pl-stk' }, urls.map(x => h('a', { href: x, target: '_blank', rel: 'noopener' }, x))), true) : '', kv('口徑', u.srcMethodW || (u.srcNote ? cut(u.srcNote, 60) : '')),
        u.srcTbd ? h('div', { class: 'rk warn' }, ic(I_ALERT), '網址或年期還沒補上（清冊標「來源待補」）。') : '',
        h('details', { class: 'pl-det' }, h('summary', null, '作業細節'), kv('機關或出處（原）', u.srcOrg), kv('名稱（原）', u.srcName), kv('年期或版本（原）', u.srcYear), kv('口徑（全文）', u.srcNote), kv('備註', u.note), kv('來源全文', u.srcFull))),
      srcs.length ? sec('用到的來源', h('div', { class: 'tg' }, srcs.map(s => tx(cut(s.name, 24), () => plShowSrc(s.id))))) : ''),
    col(u.pending ? sec('待確認理由', h('div', { class: 'rk-list' }, (reasons.length ? reasons : ['清冊標為待確認，詳見作業細節的備註。']).map(t => h('div', { class: 'rk warn' }, ic(I_ALERT), t))),
        (u.ds || []).length ? h('div', { class: 'tg' }, u.ds.map(d => { const s = (S.plan_sources || []).find(x => x.id === 's_req_' + d); return tx(d + (s ? ' ' + s.name.replace(/^D\d+\s*/, '') + '（' + (s.status || '未索取') + '）' : ''), () => plShowSrc('s_req_' + d)); })) : '') : '',
      issues.length ? sec('對應成大議題', h('div', { class: 'tg' }, issues.map(n => { const is = S.issues.find(i => Number(i.no) === n); return tx('議題 ' + n + ((is && is.name) ? '　' + cut(is.name, 18) : ''), () => { if (is) A.openDrawer('issue', is.id); else A.toast('議題清單裡找不到議題 ' + n + '。'); }); }))) : '',
      sec('審閱', rvList, S.canWrite ? h('div', { class: 'pl-rvf' }, ta, h('div', { class: 'pl-acts' }, act(true, '同意'), act(false, '有疑問'), mine ? tx('撤回我的審閱', () => plSaveReview(u, null), 'q') : '')) : h('p', { class: 'cap', style: 'margin:0' }, '你目前只有檢視權限，不能審閱。')))),
    logLine(u)] };
};


A.boot();
})();
