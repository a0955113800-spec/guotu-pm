/* 國土通檢專案控管：動態與圖表。
   原則：每個動態都要讓人看懂一件事——東西移到哪裡、時間走到哪裡、下一件是什麼；看不出意思的不做。
   一、同一筆資料換位置時用移動的（data-k 相同就是同一筆），不是消失再出現
   二、完成一件：打勾、劃掉、小點飛到完成數，下一件往上遞補，六秒內可以復原
   三、期程圖（A.planChart）：總覽和時程頁共用同一張；滑過一件事，圖上標出它的日期；改日期時標線從舊日期滑到新日期
   四、小點數字（A.dots）：履約幾天就有幾個點，換一個倒數時同一批點重新排成新的數字
   五、隔天第一次打開，今天的線從上次看的那天走到今天 */
(function () {
'use strict';
const A = window.APP, S = A.S, h = A.h;
const EASE = 'cubic-bezier(.22,.8,.24,1)', EIO = 'cubic-bezier(.6,0,.2,1)';
const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const KEY = 'gt-fx';
const saved = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
const fx = A.fx = {
  EASE, EIO,
  /* 系統設定「減少動態效果」時一律關閉；也可以在右上角自己的選單關掉 */
  on: () => !mq.matches && saved() !== '0',
  forced: () => mq.matches,
  set(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (_) {} fx.sync(); },
  sync() { document.documentElement.classList.toggle('nofx', !fx.on()); },
  wait: ms => new Promise(r => setTimeout(r, fx.on() ? ms : 0))
};
fx.sync(); if (mq.addEventListener) mq.addEventListener('change', fx.sync);

/* 補間：畫面在背景時瀏覽器不給影格，所以另外用計時器保證會走到終點 */
fx.tween = function (ms, step, done, ease) {
  if (!fx.on() || ms <= 0 || document.hidden) { step(1); if (done) done(); return () => {}; }
  const f = ease || (t => 1 - Math.pow(1 - t, 3)), t0 = performance.now(); let raf = 0, over = false;
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(tm); step(1); if (done) done(); };
  const tick = now => { if (over) return; const p = Math.max(0, Math.min(1, (now - t0) / ms)); if (p >= 1) { end(); return; } step(f(p)); raf = requestAnimationFrame(tick); };
  const tm = setTimeout(end, ms + 120); raf = requestAnimationFrame(tick);
  return () => { over = true; cancelAnimationFrame(raf); clearTimeout(tm); };
};
fx.inOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const anim = fx.anim = (el, frames, opt) => { if (!el || !el.animate || !fx.on()) return null; try { return el.animate(frames, Object.assign({ easing: EASE, duration: 300 }, opt)); } catch (_) { return null; } };
const then = (a, f) => { if (a) a.onfinish = a.oncancel = f; else f(); };

/* ---------- 換位置：畫面重畫前記下每一筆在哪裡，重畫後從原位移過去 ---------- */
const inView = (r, m) => r.width > 0 && r.bottom > -(m || 0) && r.top < window.innerHeight + (m || 0);
const keyed = root => { const m = new Map(); root.querySelectorAll('[data-k]').forEach(e => { if (!m.has(e.dataset.k)) m.set(e.dataset.k, e); }); return m; };
fx.snap = function (root) {
  const pos = new Map(), num = new Map(); if (!fx.on()) return { pos, num };
  keyed(root).forEach((e, k) => { const r = e.getBoundingClientRect(); if (inView(r, 400)) pos.set(k, { r, e }); });
  root.querySelectorAll('[data-nk]').forEach(e => num.set(e.dataset.nk, Number(e.textContent)));
  return { pos, num };
};
let layer = null;
const ghostLayer = () => { if (!layer || !layer.isConnected) { layer = h('div', { class: 'fx-l', 'aria-hidden': 'true' }); document.body.append(layer); } return layer; };
/* 離開畫面的那一筆：留一個影子淡掉，看得出是哪一筆不見了 */
function ghost(o) {
  const g = o.e.cloneNode(true); g.removeAttribute('data-k'); g.querySelectorAll('[id],[data-k]').forEach(x => { x.removeAttribute('id'); x.removeAttribute('data-k'); });
  Object.assign(g.style, { position: 'fixed', left: o.r.left + 'px', top: o.r.top + 'px', width: o.r.width + 'px', height: o.r.height + 'px', margin: 0, boxSizing: 'border-box' });
  ghostLayer().append(g); then(anim(g, [{ opacity: .8 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }), () => g.remove()); setTimeout(() => g.remove(), 400);
}
/* 亮一下：剛改完的那一列，或同事剛改過的那一列 */
const lit = new Map();
fx.mark = (key, who) => { lit.set(key, who || 'me'); };
fx.mine = key => lit.get(key) === 'me'; // 剛剛自己改的那一筆
const flash = (e, who) => { e.classList.remove('fx-lit', 'fx-lit2'); void e.offsetWidth; const c = who === 'me' ? 'fx-lit' : 'fx-lit2'; e.classList.add(c); setTimeout(() => e.classList.remove(c), 1500); };
fx.play = function (root, old) {
  const now = keyed(root), jobs = [];
  if (fx.on() && old) {
    const fresh = [];
    now.forEach((e, k) => {
      const r = e.getBoundingClientRect(), o = old.pos.get(k), vis = inView(r, 60);
      if (!o) { if (vis && old.pos.size) fresh.push(e); return; }
      const dx = e.classList.contains('gx-row') ? 0 : o.r.left - r.left, dy = o.r.top - r.top; // 甘特圖自己會橫向捲動，左右的差不算換位置
       if ((Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) || (!vis && !inView(o.r))) return;
      jobs.push(() => { const far = Math.min(1, Math.hypot(dx, dy) / 700); if (Math.abs(dy) > 60 || Math.abs(dx) > 60) e.classList.add('fx-mv');
        then(anim(e, [{ transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)` }, { transform: 'none' }], { duration: 280 + far * 240 }), () => e.classList.remove('fx-mv')); });
    });
    if (fresh.length <= 14) fresh.forEach((e, i) => jobs.push(() => anim(e, e.dataset.in === 'pop' ? [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .7 }, { transform: 'none' }] : [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: Math.min(i * 20, 160), fill: 'backwards' })));
    const gone = []; old.pos.forEach((o, k) => { if (!now.has(k) && k !== fx.gone && inView(o.r)) gone.push(o); });
    if (gone.length <= 14) gone.filter(o => !gone.some(p => p !== o && p.e.contains(o.e))).forEach(ghost);
    // 數字真的變了才滾過去
    root.querySelectorAll('[data-nk]').forEach(e => { const b = Number(e.textContent), a = old.num.get(e.dataset.nk); if (a == null || a === b || !isFinite(a) || !isFinite(b)) return;
      fx.tween(Math.min(700, 300 + Math.abs(b - a) * 20), p => { e.textContent = String(Math.round(a + (b - a) * p)); }, () => { e.textContent = String(b); }); e.classList.add('fx-chg'); setTimeout(() => e.classList.remove('fx-chg'), 900); });
  }
  fx.gone = null; jobs.forEach(j => j());
  if (lit.size) { lit.forEach((who, k) => { const e = now.get(k); if (e) flash(e, who); }); lit.clear(); }
};
/* 換頁：只有很短的淡入；去了哪一頁看頁首的黑色膠囊滑到哪裡 */
fx.enter = root => anim(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
/* 展開：從那一列往下打開 */
fx.unfold = function (el, ms) { if (!el) return; const H = el.offsetHeight; if (!H) return; el.style.overflow = 'hidden'; then(anim(el, [{ height: 0, opacity: 0 }, { height: H + 'px', opacity: 1 }], { duration: ms || 240 }), () => { el.style.overflow = ''; }); };
/* 收起：往上收回那一列 */
fx.fold = function (el, end) { const H = el && el.offsetHeight; if (!H || !fx.on() || document.hidden) { end(); return; } el.style.overflow = 'hidden'; let over = false; const fin = () => { if (over) return; over = true; end(); }; then(anim(el, [{ height: H + 'px', opacity: 1 }, { height: 0, opacity: 0 }], { duration: Math.min(260, 140 + H * .12), fill: 'forwards' }), fin); setTimeout(fin, 420); };

/* ---------- 一個小點從這裡飛到那裡：完成 → 完成數；改日期 → 期程圖上的新日期 ---------- */
const mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
fx.fly = async function (from, to) {
  if (!fx.on() || !from || !to) return; const a = from.getBoundingClientRect ? mid(from.getBoundingClientRect()) : from, b = to.getBoundingClientRect ? mid(to.getBoundingClientRect()) : to;
  if (b.y < -20 || b.y > innerHeight + 20) return;
  const dot = h('i', { class: 'fx-dot' }); dot.style.left = a.x + 'px'; dot.style.top = a.y + 'px'; ghostLayer().append(dot);
  const dx = b.x - a.x, dy = b.y - a.y, ms = Math.min(620, 340 + Math.hypot(dx, dy) * .22);
  anim(dot, [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .5}px,${dy * .5 - 40}px) scale(1.2)`, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(.7)` }], { duration: ms, easing: EIO, fill: 'forwards' });
  await fx.wait(ms); dot.remove();
};
/* 完成一件：按鈕變成打勾 → 文字由左到右劃掉 → 小點飛到完成數 → 存檔後這一列收起來、下面往上遞補 */
fx.finish = async function (row, to) {
  if (!row || !fx.on()) return; row.classList.add('fx-done'); await fx.wait(380);
  const t = to && document.querySelector(to), c = row.querySelector('.go,.chk'); if (t && c) await fx.fly(c, t);
};

/* 可以復原的提示：做錯了馬上按回來 */
let undoT = 0;
A.toastUndo = function (msg, undo) {
  document.querySelectorAll('.toast').forEach(x => x.remove()); clearTimeout(undoT);
  const t = h('div', { class: 'toast un', role: 'status' }, h('span', null, msg), undo ? h('button', { type: 'button', onclick: () => { t.remove(); undo(); } }, '復原') : '', h('i'));
  document.body.append(t); undoT = setTimeout(() => t.remove(), 6000);
};

/* ---------- 第一次出現才播的動畫：同一張圖重畫時不重播 ---------- */
const seen = new Set();
fx.fresh = k => { if (seen.has(k)) return false; seen.add(k); return fx.on() && !document.hidden; };

/* ---------- 期程圖 ----------
   一個階段一條，月份在上面，今天是一條直線。畫好之後一直留著用，重畫頁面時只搬位置；日期有變，長條自己滑到新位置。
   set({ a, b 範圍, ph 階段[{ id, t, a, b, st, k 顏色, n 項數, open }], dot 會議[{ d, t, st, open }], flag 期限[{ d, t, open }] }) */
const LAST = 'gt-last', md = d => A.md(d), pos = (d, a, b) => A.diff(d, a) / A.diff(b, a) * 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const charts = {};
A.planChart = function (id) {
  if (charts[id]) return charts[id];
  const E = { mo: h('div', { class: 'pc-mo' }), rs: h('div', { class: 'pc-rs' }), st: h('div', { class: 'pc-st' }), sp: h('div', { class: 'pc-sp' }), td: h('div', { class: 'pc-td' }, h('b', null, '')), mk: h('div', { class: 'pc-mk' }, h('b', null, '')) };
  const el = h('div', { class: 'pc' }, h('div', { class: 'pc-in' }, E.sp, E.mo, E.rs, E.st, E.td, E.mk)), c = charts[id] = { el, a: '', b: '', bars: new Map(), hold: 0 };
  const fit = () => { const W = E.rs.clientWidth; if (!W) return; c.bars.forEach(x => { const l = x.l / 100 * W, w = x.w / 100 * W, tw = x.s.scrollWidth + 16, out = w < tw; x.e.classList.toggle('out', out); x.e.classList.toggle('lft', out && l + w + tw + 8 > W); }); };
  new ResizeObserver(fit).observe(E.rs); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  c.set = function (o) {
    const first = !c.a, old = c.a ? [c.a, c.b] : null; c.a = o.a; c.b = o.b; const X = d => pos(d, o.a, o.b);
    E.mo.replaceChildren(); for (let d = o.a, i = 0; d < o.b; i++) { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)), e = m === 12 ? (y + 1) + '-01-01' : y + '-' + String(m + 1).padStart(2, '0') + '-01'; E.mo.append(h('span', { class: m === 1 || !i ? 'y' : null, style: 'left:' + X(d) + '%;width:' + (X(e) - X(d)) + '%' }, m === 1 || !i ? h('b', null, (y - 1911) + ' 年') : '', String(m))); d = e; }
    const grow = first && fx.fresh('pc-' + id), keep = new Set(); let prev = null;
    o.ph.forEach((p, i) => { let x = c.bars.get(p.id); const l = X(p.a), w = Math.max(.5, X(A.addDays(p.b, 1)) - l); keep.add(p.id);
      if (!x) { x = { r: h('div', { class: 'pc-r' }), e: h('button', { type: 'button', class: 'pc-b' }), s: h('span') }; x.e.append(x.s); x.r.append(x.e); c.bars.set(p.id, x); x.e.addEventListener('click', () => x.p.open && x.p.open()); x.e.addEventListener('pointerenter', () => c.span(x.p.a, x.p.b, true)); x.e.addEventListener('pointerleave', () => c.span()); }
      else if (Math.abs(x.l - l) > .05 || Math.abs(x.w - w) > .05) { const f = { left: x.l + '%', width: x.w + '%' }, t = { left: l + '%', width: w + '%' }; if (old) requestAnimationFrame(() => anim(x.e, [f, t], { duration: 600, easing: EIO })); }
      Object.assign(x, { p, l, w }); x.s.textContent = p.t; x.e.className = 'pc-b k' + p.k + (p.st ? ' ' + p.st : ''); x.e.style.left = l + '%'; x.e.style.width = w + '%'; x.e.title = p.t + '，' + A.mdw(p.a) + '到 ' + A.mdw(p.b) + (p.n ? '，' + p.n + ' 項' : ''); x.e.dataset.ph = p.id;
      if (prev ? prev.nextSibling !== x.r : E.rs.firstChild !== x.r) prev ? prev.after(x.r) : E.rs.prepend(x.r); prev = x.r;
      if (grow) anim(x.e, [{ clipPath: 'inset(0 100% 0 0 round 6px)' }, { clipPath: 'inset(0 0 0 0 round 6px)' }], { duration: 620, delay: 120 + i * 70, fill: 'backwards' }); });
    c.bars.forEach((x, k) => { if (!keep.has(k)) { x.r.remove(); c.bars.delete(k); } });
    const ds = (o.dot || []).filter(m => m.d >= o.a && m.d < o.b).map(m => Object.assign({ x: X(m.d), y: 10 }, m)).sort((p, q) => p.x - q.x);
    for (let i = 0; i < ds.length;) { let j = i; while (j + 1 < ds.length && ds[j + 1].x - ds[j].x < 1.25) j++; if (j > i) for (let k = i; k <= j; k++) ds[k].y = (k - i) % 2 ? 17 : 3; i = j + 1; } // 日期太近的上下錯開
    E.st.replaceChildren(...ds.map(m => h('button', { type: 'button', class: 'pc-o' + (m.st ? ' ' + m.st : ''), style: 'left:' + m.x + '%;top:' + m.y + 'px', title: A.mdw(m.d) + '，' + m.t, 'aria-label': A.mdw(m.d) + '，' + m.t, 'data-d': m.d, onclick: m.open })),
      ...(o.flag || []).filter(m => m.d >= o.a && m.d < o.b).map(m => h('button', { type: 'button', class: 'pc-f' + (X(m.d) > 84 ? ' lft' : ''), style: 'left:' + X(m.d) + '%', 'data-d': m.d, onclick: m.open }, h('i'), h('span', null, m.t + ' ' + md(m.d)))));
    const t = A.today(), x1 = clamp(X(t), 0, 100); E.td.style.left = x1 + '%'; E.td.firstChild.textContent = '今天 ' + md(t); E.td.classList.toggle('lft', x1 > 88); E.td.hidden = t < o.a || t >= o.b;
    if (first || c.t !== t) { let from = c.t || ''; if (first) try { from = localStorage.getItem(LAST) || ''; } catch (_) {} const back = from && from < t && from >= o.a; if (grow || back && (!first || fx.fresh('pc-td'))) anim(E.td, [{ left: (back ? X(from) : 0) + '%' }, { left: x1 + '%' }], { duration: back ? 1300 : 1100, delay: 250, easing: EIO, fill: 'backwards' }); c.t = t; try { localStorage.setItem(LAST, t); } catch (_) {} }
    fit(); requestAnimationFrame(fit); return c;
  };
  /* 底色標出一段：要處理看的範圍、滑過的階段 */
  c.span = function (p, q, tmp) { const s = tmp ? [p, q] : p ? (c.base = [p, q]) : c.base; if (p === null) { c.base = null; E.sp.style.opacity = 0; return; } if (!s || !c.a) { E.sp.style.opacity = 0; return; } const l = clamp(pos(s[0], c.a, c.b), 0, 100), r = clamp(pos(A.addDays(s[1], 1), c.a, c.b), 0, 100); E.sp.style.left = l + '%'; E.sp.style.width = Math.max(.35, r - l) + '%'; E.sp.style.opacity = r > l ? 1 : 0; };
  /* 標出某一天；from 有給就從那一天滑過去（改日期時用） */
  c.mark = function (d, from) {
    const now = performance.now(); if (!from && now < c.hold) return; const x = d ? pos(d, c.a, c.b) + .5 / A.diff(c.b, c.a) * 100 : -1, ok = d && x >= 0 && x <= 100; clearTimeout(c.t);
    if (from) { c.hold = now + 1700; c.t = setTimeout(() => { c.hold = 0; c.mark(''); }, 1750); }
    E.mk.classList.toggle('on', !!ok); if (!ok) return; E.mk.firstChild.textContent = A.mdw(d); E.mk.classList.toggle('lft', x > 86); E.mk.style.left = x + '%';
    if (from) anim(E.mk, [{ left: clamp(pos(from, c.a, c.b), 0, 100) + '%' }, { left: x + '%' }], { duration: 760, easing: EIO });
  };
  return c;
};
const live = f => Object.values(charts).forEach(c => { if (c.el.isConnected && c.a) f(c); });
A.mark = (d, from) => live(c => c.mark(d, from));
A.span = (p, q) => Object.values(charts).forEach(c => c.span(p, q));
/* 改日期：標線從舊日期滑到新日期，看得出往前還是往後、差多少 */
fx.toDate = async function (from, to) { if (!fx.on() || !to) return; let any = false; live(c => { const r = c.el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) any = true; }); A.mark(to, from || A.today()); if (any) await fx.wait(260); };
let over = null;
document.addEventListener('pointerover', e => { const t = e.target.closest ? e.target.closest('[data-d]') : null; if (t === over) return; over = t; A.mark(t ? t.dataset.d : ''); });

/* ---------- 小點數字 ----------
   點的數量＝履約總天數，走過的天數用淺一階的顏色，今天那一顆最大。數字換了，同一批點自己跑到新的位置 */
A.dots = function (o) {
  const cv = h('canvas', { class: o.cls || null, 'aria-hidden': 'true' }), x = cv.getContext('2d'); let N = 0, W = 0, H = 0, dpr = 1, cur = [], tar = [], t0 = 0, txt = '', mx = -999, my = -999, vis = true, raf = 0, rt = 0, ink = '#20282d', past = '#6fb51a', look = true;
  const size = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
  const shape = s => { const c = document.createElement('canvas'); c.width = W; c.height = H; const z = c.getContext('2d', { willReadFrequently: true }); let fs = H * 1.3; const f = () => { z.font = '700 ' + fs + 'px "Inter Tight","Noto Sans TC",sans-serif'; return z.measureText(s); }; let m = f(); const lim = W * .985; if (m.width > lim) { fs *= lim / m.width; m = f(); }
    const as = m.actualBoundingBoxAscent, ds = m.actualBoundingBoxDescent, k = Math.min(1, H * .97 / (as + ds)); if (k < 1) { fs *= k; m = f(); } z.fillText(s, m.actualBoundingBoxLeft, (H + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    const im = z.getImageData(0, 0, W, H).data, hit = (q, y) => im[((y | 0) * W + (q | 0)) * 4 + 3] > 120; let lo = 1.5, hi = 40, best = null;
    for (let k2 = 0; k2 < 16; k2++) { const g = (lo + hi) / 2, a = []; let j = 0; for (let y = g / 2; y < H; y += g * .866, j++) for (let q = j % 2 ? g : g / 2; q < W; q += g) if (hit(q, y)) a.push([q, y]); if (a.length >= N) { best = [a, g]; lo = g; } else hi = g; }
    if (!best) return []; let [a, g] = best; const ex = a.length - N; if (ex > 0) { const st = a.length / ex, drop = new Set(); for (let i = 0; i < ex; i++) drop.add(Math.floor(i * st + st / 2)); a = a.filter((_, i) => !drop.has(i)); } return a.slice(0, N).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(p => [p[0], p[1], g * .42]); };
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const draw = now => { raf = 0; if (look && cv.isConnected) { const s = getComputedStyle(cv); ink = s.getPropertyValue('--di').trim() || ink; past = s.getPropertyValue('--dp').trim() || past; look = false; } const calm = !fx.on(), T = calm ? 9 : (now - t0) / 1000; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    for (let i = 0; i < tar.length; i++) { const c = cur[i], q = tar[i], p = clamp((T - c.w) / .95, 0, 1), k = ease(p); let px = c.a + (q[0] - c.a) * k + Math.sin(k * Math.PI) * c.bx, py = c.b + (q[1] - c.b) * k + Math.sin(k * Math.PI) * c.by, r = c.r + (q[2] - c.r) * k; c.x = px; c.y = py; c.z = r;
      r *= .72 + .34 * (calm ? .7 : .5 + .5 * Math.sin(px * .021 + py * .013 - now * .0011)); const dx = px - mx, dy = py - my, ds = dx * dx + dy * dy; if (ds < 1500) { const f = (1 - ds / 1500) * 9, l = Math.sqrt(ds) || 1; px += dx / l * f; py += dy / l * f; }
      const day = i + 1; x.fillStyle = day < o.day() ? past : ink; if (day === o.day()) r = Math.max(r * 1.9, 3.6); x.beginPath(); x.arc(px, py, Math.max(.4, r), 0, 7); x.fill(); }
    if (vis && !calm && !document.hidden && cv.isConnected) raf = requestAnimationFrame(draw); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  const go = () => { if (!W || !txt) return; N = o.n(); const nx = shape(txt); while (cur.length < N) cur.push({ x: Math.random() * W, y: Math.random() * H, z: 1 }); tar = nx; t0 = performance.now(); cur.forEach((c, i) => { c.a = c.x; c.b = c.y; c.r = c.z || 1; c.w = i / N * .5 + Math.random() * .12; c.bx = (Math.random() - .5) * 60; c.by = (Math.random() - .5) * 60; }); kick(); };
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; }); cv.addEventListener('pointerleave', () => { mx = my = -999; });
  new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; if (vis) kick(); }).observe(cv); document.addEventListener('visibilitychange', kick);
  new ResizeObserver(() => { if (!cv.clientWidth || (cv.clientWidth === W && cv.clientHeight === H)) return; const had = W; size(); if (!had) { const run = () => go(); document.fonts && document.fonts.load ? document.fonts.load('700 100px "Inter Tight"', '0123456789').then(run, run) : run(); return; } clearTimeout(rt); rt = setTimeout(go, 120); }).observe(cv);
  return { el: cv, set(s) { look = true; s = String(s); if (s === txt) { kick(); return; } txt = s; go(); } };
};
})();
