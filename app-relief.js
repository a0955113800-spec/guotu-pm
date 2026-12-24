/* 國土通檢專案控管：立體臺灣。
   總覽是橫躺的（從臺灣海峽往東看），會議頁是直立的；兩頁共用同一個，換頁時整座島轉過去。
   滑鼠移動時微微轉動；滑到某場公聽會，那個縣市會升起來。只在有變動時才重畫。
   沒有顯示卡加速時先試畫幾張，太慢或不支援 WebGL2 才改用事先算好的圖（tw/lie.webp、tw/stand.webp）。
   資料：地形＝內政部 100 公尺網格數值地形模型；縣市界＝內政部直轄市、縣市界線 114.03.18 版 */
(function () {
'use strict';
const A = window.APP, h = A.h, G = window.TWG; if (!G) return;
const VER = '1', EX = 3.3, TH = 2.6, UP = 8, DC = 1500, RZ = 700, RAD = Math.PI / 180, GX = 460, GY = 657, N = 24;
const POSE = { lie: { az: 96.5, el: 35.5 }, stand: { az: 0, el: 52 } };
const R = A.relief = { mode: '', src: '地形：內政部 100 公尺網格數值地形模型（94 至 95 年航測）；縣市界：內政部 114.03.18 版' };
let gl = null, cv = null, st = null, lab = null, still = null, box = null, pose = 'lie', marks = [], W = 0, H = 0, dpr = 1, P = null, land = null, ready = false, soft = false, raf = 0, last = 0, fresh = true, pad = [0, 0, 0, 0], avoid = '';
const cur = { az: 96.5, el: 35.5, s: 1, x: 0, y: 0, g: 0, px: 0, py: 0, dx: 0, dy: 0, up: new Float32Array(N), ti: new Float32Array(N) }, to = { az: 96.5, el: 35.5, s: 1, x: 0, y: 0, px: 0, py: 0, dx: 0, dy: 0, hot: 0 };
const calm = () => !A.fx || !A.fx.on();

/* ---------- 投影：公里 → 畫面 ---------- */
const trig = q => ({ c: Math.cos(q.az * RAD), s: Math.sin(q.az * RAD), ce: Math.cos(q.el * RAD), se: Math.sin(q.el * RAD) });
const proj = (t, x, y, z) => { const X = t.c * x - t.s * y, Y = t.s * x + t.c * y, w = 1 + (Y * t.ce - z * t.se) / DC; return [X / w, (Y * t.se + z * t.ce) / w]; };
const mapXY = (kx, ky) => [kx - G.w / 2, G.h / 2 - ky];
const hAt = (kx, ky) => { if (!land) return 0; const i = Math.max(0, Math.min(land.w - 1, Math.round(kx / G.w * land.w))), j = Math.max(0, Math.min(land.h - 1, Math.round(ky / G.h * land.h))), q = land.d[(j * land.w * 2 + i) * 4] / 255; return q * q * 3.95 * EX; };
/* 把整座島放進目前的框：先用基準角度算一次，之後的微轉不再縮放 */
function fit(p) {
  const t = trig(POSE[p]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const add = (x, y, z) => { const q = proj(t, x, y, z); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; };
  G.wall.forEach(l => { for (let i = 0; i < l.length; i += 8) { const m = mapXY(l[i], l[i + 1]); add(m[0], m[1], 0); add(m[0], m[1], -TH); } });
  if (land) for (let j = 0; j < 60; j++) for (let i = 0; i < 40; i++) { const kx = (i + .5) / 40 * G.w, ky = (j + .5) / 60 * G.h, z = hAt(kx, ky); if (z > 3) { const m = mapXY(kx, ky); add(m[0], m[1], z); } }
  const w = Math.max(60, W - pad[3] - pad[1]), hh = Math.max(60, H - pad[0] - pad[2]), s = Math.min(w / (x1 - x0), hh / (y1 - y0));
  return { s, x: (pad[3] - pad[1]) / 2 - (x0 + x1) / 2 * s, y: (pad[2] - pad[0]) / 2 - (y0 + y1) / 2 * s };
}
const now = () => ({ az: cur.az + cur.px + cur.dx, el: Math.max(18, Math.min(80, cur.el + cur.py + cur.dy)) });
function matrix() {
  const t = trig(now()), kx = 2 * cur.s / W, ky = 2 * cur.s / H, ox = 2 * cur.x / W, oy = 2 * cur.y / H, a = t.s * t.ce / DC, b = t.c * t.ce / DC, c = -t.se / DC;
  return new Float32Array([t.c * kx + ox * a, t.s * t.se * ky + oy * a, t.s * t.ce / RZ, a, -t.s * kx + ox * b, t.c * t.se * ky + oy * b, t.c * t.ce / RZ, b, ox * c, t.ce * ky + oy * c, -t.se / RZ, c, ox, oy, 0, 1]);
}

/* ---------- WebGL ---------- */
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
const HS = 'uniform sampler2D uH;uniform sampler2D uI;uniform float uUp[24];\nfloat hgt(vec2 g){float q=textureLod(uH,vec2(clamp(g.x*.5,.0008,.4992),g.y),0.).r;return q*q*3.95;}\nint cid(vec2 g){ivec2 z=textureSize(uI,0);return int(texelFetch(uI,clamp(ivec2(g*vec2(z)),ivec2(0),z-1),0).r*255.+.5);}\n';
const SD = 'float sdf(vec2 g){return texture(uH,vec2(clamp(.5+g.x*.5,.5008,.9992),g.y)).r*30.-24.;}\n';
const SRC = {
  land: [HEAD + HS + 'uniform mat4 uM;uniform vec2 uS;uniform float uG;uniform ivec2 uN;out vec2 g;out float vU;\nvoid main(){int i=gl_VertexID;g=vec2(float(i%uN.x),float(i/uN.x))/vec2(uN-1);int d=cid(g);float u=d<24?uUp[d]:0.;vU=u;gl_Position=uM*vec4((g.x-.5)*uS.x,(.5-g.y)*uS.y,hgt(g)*' + EX.toFixed(2) + '*uG+u,1.);}',
    HEAD + HS + SD + 'uniform sampler2D uC;uniform float uTi[24];uniform float uDim;uniform vec3 uTc;in vec2 g;in float vU;out vec4 o;\nvoid main(){float d=sdf(g);float a=clamp(d/max(fwidth(d),.02)+.5,0.,1.);if(a<.02)discard;vec3 c=texture(uC,g).rgb;int k=cid(g);float t=k<24?uTi[k]:0.;float full=k<24?uUp[k]:0.;float edge=smoothstep(.12,.6,abs(vU-full));c=mix(c,c*uTc,t);c=mix(c,vec3(.60,.62,.65)*mix(vec3(1.),uTc,.7),edge);c*=uDim;o=vec4(c*a,a);}'],
  wall: [HEAD + 'layout(location=0)in vec4 p;layout(location=1)in vec2 q;uniform mat4 uM;uniform float uUp[24];uniform float uTi[24];uniform float uG;out float v;out float n;out float t;\nvoid main(){int d=int(q.x+.5);float u=d<24?uUp[d]:0.;t=d<24?uTi[d]:0.;v=p.z;n=q.y;float z=p.z>.5?u+.05:-' + TH.toFixed(2) + '*uG;gl_Position=uM*vec4(p.xy,z,1.);}',
    HEAD + 'uniform float uDim;uniform vec3 uTc;in float v;in float n;in float t;out vec4 o;void main(){vec3 c=vec3(.66,.685,.715)*(.86+.24*n)*(.80+.20*v);c=mix(c,c*uTc,t);o=vec4(c*uDim,1.);}'],
  shade: [HEAD + 'uniform mat4 uM;uniform vec2 uS;uniform float uG;out vec2 g;void main(){vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*1.36-.18;g=q;gl_Position=uM*vec4((q.x-.5)*uS.x,(.5-q.y)*uS.y,-' + TH.toFixed(2) + '*uG,1.);}',
    HEAD + 'uniform sampler2D uH;' + SD + 'uniform vec2 uO;uniform float uA;uniform vec2 uR;in vec2 g;out vec4 o;void main(){vec2 q=clamp(g+uO,0.,1.);float d=0.;for(int i=0;i<8;i++){float a=float(i)*.785;d+=sdf(clamp(q+vec2(cos(a),sin(a))*vec2(.014,.010),0.,1.));}d/=8.;vec2 e=max(vec2(0.),abs(g-.5)-.5);vec2 b=min(gl_FragCoord.xy,uR-gl_FragCoord.xy)/(uR.y*.09);float a=uA*pow(smoothstep(-17.,4.,d),1.9)*(1.-smoothstep(0.,.10,length(e)))*smoothstep(0.,1.,min(b.x,b.y));o=vec4(vec3(.10,.13,.17)*a,a);}']
};
function prog(k) {
  const p = gl.createProgram(); SRC[k].forEach((s, i) => { const x = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(k + (i ? ' fs ' : ' vs ') + gl.getShaderInfoLog(x)); gl.attachShader(p, x); });
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ' ' + gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, a.name); } return { p, u };
}
const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'tw/' + u + '?v=' + VER; });
function tex(unit, im, mip, near) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (mip) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) { gl.generateMipmap(gl.TEXTURE_2D); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
}
function meshLand() { // 只留有陸地的格子
  const near = (i, j) => { const x = Math.min(land.w - 1, Math.round(i / (GX - 1) * (land.w - 1))) + land.w, y = Math.min(land.h - 1, Math.round(j / (GY - 1) * (land.h - 1))); return land.d[(y * land.w * 2 + x) * 4] / 255 * 30 - 24; };
  const on = new Uint8Array(GX * GY); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) on[j * GX + i] = near(i, j) > -.8 ? 1 : 0;
  const ix = []; for (let j = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) { const a = j * GX + i; if (on[a] | on[a + 1] | on[a + GX] | on[a + GX + 1]) ix.push(a, a + GX, a + 1, a + 1, a + GX, a + GX + 1); }
  return new Uint32Array(ix);
}
function meshWall(ids) { // 海岸的側壁：上緣跟著縣市一起升起
  const v = []; const idAt = (x, y) => { const i = Math.max(0, Math.min(ids.w - 1, Math.floor(x / G.w * ids.w))), j = Math.max(0, Math.min(ids.h - 1, Math.floor(y / G.h * ids.h))); return ids.d[(j * ids.w + i) * 4]; };
  G.wall.forEach(l => { const n = l.length / 2; let ar = 0; for (let i = 0; i < n; i++) { const k = (i + 1) % n; ar += l[i * 2] * l[k * 2 + 1] - l[k * 2] * l[i * 2 + 1]; }
    const sg = ar > 0 ? 1 : -1; for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = [l[i * 2], l[i * 2 + 1]], b = [l[k * 2], l[k * 2 + 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = dy / L * sg, ny = -dx / L * sg, li = Math.max(0, .5 + .5 * (nx * .74 - ny * .67)), A1 = mapXY(...a), B1 = mapXY(...b), ia = idAt(...a), ib = idAt(...b);
      const V = (m, z, d) => v.push(m[0], m[1], z, 0, d, li); V(A1, 1, ia); V(A1, 0, ia); V(B1, 1, ib); V(B1, 1, ib); V(A1, 0, ia); V(B1, 0, ib); } });
  return new Float32Array(v);
}
async function start() {
  if (localStorage.getItem('gt-3d') === '0') return false;
  const open = strict => { cv = h('canvas', { class: 'tw-c', 'aria-hidden': 'true' }); return cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: strict }); };
  gl = open(true); if (!gl) { soft = true; gl = open(false); } if (!gl) return false;
  const [c, hs, id] = await Promise.all([img('shade.webp'), img('hs.webp'), img('id.png')]);
  const px = im => { const k = document.createElement('canvas'); k.width = im.naturalWidth; k.height = im.naturalHeight; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
  land = { w: hs.naturalWidth / 2, h: hs.naturalHeight, d: px(hs) }; const ids = { w: id.naturalWidth, h: id.naturalHeight, d: px(id) };
  P = { land: prog('land'), wall: prog('wall'), shade: prog('shade') }; tex(0, c, true); tex(1, hs); tex(2, id, false, true);
  const ix = meshLand(); P.vL = gl.createVertexArray(); gl.bindVertexArray(P.vL); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); P.nL = ix.length;
  const wv = meshWall(ids); P.vW = gl.createVertexArray(); gl.bindVertexArray(P.vW); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, wv, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); P.nW = wv.length / 6; P.vS = gl.createVertexArray();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; ready = false; useStill(); });
  return true;
}
/* 沒有顯示卡加速時量一下畫一張要多久 */
function slow() { const g = cur.g, px = new Uint8Array(4); let ms = 0; cur.g = 1; for (let i = 0; i < 4; i++) { const a = performance.now(); paint(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) ms += performance.now() - a; } cur.g = g; R.ms = Math.round(ms / 3); return ms / 3 > 45; }
const dark = () => document.documentElement.getAttribute('data-theme') === 'dark';
function paint() {
  if (!ready || !W || !gl) return; const M = matrix(), dk = dark(), dim = dk ? .80 : 1, tc = [1.0, .80, .64];
  gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let q = P.shade; gl.useProgram(q.p); gl.depthMask(false); gl.uniformMatrix4fv(q.u.uM, false, M); gl.uniform2f(q.u.uS, G.w, G.h); gl.uniform1f(q.u.uG, cur.g); gl.uniform1i(q.u.uH, 1); gl.uniform2f(q.u.uO, pose === 'lie' ? .022 : -.010, pose === 'lie' ? -.004 : -.016); gl.uniform1f(q.u.uA, (dk ? .55 : .30) * cur.g); gl.uniform2f(q.u.uR, cv.width, cv.height); gl.bindVertexArray(P.vS); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
  q = P.wall; gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uM, false, M); gl.uniform1fv(q.u.uUp, cur.up); gl.uniform1fv(q.u.uTi, cur.ti); gl.uniform1f(q.u.uG, cur.g); gl.uniform1f(q.u.uDim, dim); gl.uniform3fv(q.u.uTc, tc); gl.bindVertexArray(P.vW); gl.drawArrays(gl.TRIANGLES, 0, P.nW);
  q = P.land; gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uM, false, M); gl.uniform2f(q.u.uS, G.w, G.h); gl.uniform1f(q.u.uG, cur.g); gl.uniform2i(q.u.uN, GX, GY); gl.uniform1fv(q.u.uUp, cur.up); gl.uniform1fv(q.u.uTi, cur.ti); gl.uniform1f(q.u.uDim, dim); gl.uniform3fv(q.u.uTc, tc); gl.uniform1i(q.u.uC, 0); gl.uniform1i(q.u.uH, 1); gl.uniform1i(q.u.uI, 2); gl.bindVertexArray(P.vL); gl.drawElements(gl.TRIANGLES, P.nL, gl.UNSIGNED_INT, 0);
}
/* 每一格往目標靠近；都到了就停，不佔資源 */
function tick(t) {
  raf = 0; const dt = Math.min(.05, last ? (t - last) / 1000 : .016); last = t; let mov = false; const quick = calm();
  const ez = (o, k, v, r, eps) => { const d = v - o[k]; if (Math.abs(d) < eps || quick) { o[k] = v; return; } o[k] += d * (1 - Math.exp(-dt * r)); mov = true; };
  ez(cur, 'az', to.az, 4.6, .02); ez(cur, 'el', to.el, 4.6, .02); ez(cur, 's', to.s, 4.6, .001); ez(cur, 'x', to.x, 4.6, .1); ez(cur, 'y', to.y, 4.6, .1); ez(cur, 'px', to.px, 6, .01); ez(cur, 'py', to.py, 6, .01); ez(cur, 'dx', to.dx, 9, .02); ez(cur, 'dy', to.dy, 9, .02); ez(cur, 'g', 1, 3.2, .003);
  for (let i = 0; i < N; i++) { ez(cur.up, i, i && i === to.hot ? UP : 0, 9, .02); ez(cur.ti, i, i && i === to.hot ? 1 : 0, 10, .01); }
  paint(); place(); if (mov) kick(); else last = 0;
}
const kick = () => { if (!raf && ready) raf = requestAnimationFrame(tick); };

/* ---------- 標籤：黑底白字、細線、圓點（和縣市的位置綁在一起） ---------- */
const at = (m, end) => { const c = G.c[m.county]; if (!c) return null; if (R.mode === 'gl') { const o = end ? to : cur, t = trig(end ? POSE[pose] : now()), q = mapXY(c[1], c[2]), p = proj(t, q[0], q[1], hAt(c[1], c[2]) * (end ? 1 : cur.g) + (end ? 0 : cur.up[c[0]])); return [W / 2 + p[0] * o.s + o.x, H / 2 - p[1] * o.s - o.y]; }
  const s = G.still[pose], q = s.pos[m.county]; if (!q || !still) return null; const k = Math.min(W / s.w, H / s.h), ox = (W - s.w * k) / 2, oy = (H - s.h * k) / 2; return [ox + q[0] * s.w * k, oy + q[1] * s.h * k]; };
function place() { marks.forEach(m => { const p = at(m); if (!p) { m.e.hidden = true; return; } m.e.hidden = false; m.e.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)'; }); }
/* 標籤彼此不要疊在一起，也不蓋到別的圓點：每個標籤試幾種線長和左右位置，上面太擠就掛在圓點下方，輪流挑最不擠的，幾輪就穩定 */
function arrange() {
  const L = marks.map(m => ({ m, p: at(m, true), w: m.b.offsetWidth, h: m.b.offsetHeight })).filter(o => o.p && o.w), sr = st.getBoundingClientRect(), av = avoid ? [...document.querySelectorAll(avoid)].map(e => { const r = e.getBoundingClientRect(); return [r.left - sr.left, r.top - sr.top, r.right - sr.left, r.bottom - sr.top]; }) : [];
  const box = (o, l, f) => { const x = Math.max(2, Math.min(W - o.w - 2, o.p[0] - Math.max(12, Math.min(o.w - 12, o.w * f)))), y = l < 0 ? o.p[1] - l : o.p[1] - l - o.h; return [x, y, x + o.w, y + o.h, l]; };
  const cut = (a, b, g) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + g) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + g), dot = p => [p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9], line = (p, r) => (r[4] < 0 ? [p[0] - 3, p[1], p[0] + 3, r[1]] : [p[0] - 3, r[3], p[0] + 3, p[1]]);
  const cost = (o, r) => { let c = Math.max(0, -r[1]) * 900 + Math.max(0, r[3] - H) * 900 + (r[4] < 0 ? 170 - r[4] : r[4]) * 1.2 + Math.abs((r[0] + r[2]) / 2 - o.p[0]) * .25; L.forEach(q => { if (q !== o) c += cut(r, q.r, 6) * 8 + cut(r, dot(q.p), 0) * 30 + cut(r, line(q.p, q.r), 0) * 10 + cut(q.r, line(o.p, r), 0) * 10; }); av.forEach(q => { c += cut(r, q, 0) * 20; }); return c; };
  L.forEach(o => { o.r = box(o, 24, .62); });
  for (let k = 0; k < 6; k++) L.forEach(o => { let bc = Infinity, best = null; [24, 14, 40, 58, 78, 100, 126, -14, -24, -40].forEach(l => [.62, .4, .2, .86, 0, 1].forEach(f => { const r = box(o, l, f), c = cost(o, r); if (c < bc) { bc = c; best = r; } })); o.r = best; });
  L.forEach(o => { o.m.e.style.setProperty('--l', Math.abs(o.r[4]) + 'px'); o.m.e.classList.toggle('dn', o.r[4] < 0); o.m.e.style.setProperty('--o', (o.r[0] - o.p[0]).toFixed(1) + 'px'); });
}
function drawMarks(list) {
  const old = new Map(marks.map(m => [m.id, m])); marks = list.filter(m => G.c[m.county]).map(m => { const o = old.get(m.id), sig = [m.county, m.t, m.s, m.st].join('|'); old.delete(m.id); if (o && o.sig === sig) { o.open = m.open; return o; }
    const q = Object.assign({ sig }, m); q.b = h('b', null, m.t, m.s ? h('small', null, m.s) : ''); q.e = h('button', { type: 'button', class: 'tw-t' + (m.st ? ' ' + m.st : ''), 'data-mark': m.id, onclick: () => q.open && q.open(), onpointerenter: () => R.hot(m.county), onpointerleave: () => R.hot('') }, q.b, h('i'), h('u')); if (o) o.e.replaceWith(q.e); else lab.append(q.e); return q; });
  old.forEach(o => o.e.remove());
}
const insets = () => { const g = h('div', { class: 'tw-in' }); (G.inset || []).forEach(q => { const k = 44 / Math.max(q.w, q.h), s = A.s('svg', { viewBox: '-3 -3 ' + (q.w + 6) + ' ' + (q.h + 6), width: (q.w + 6) * k, height: (q.h + 6) * k, 'aria-hidden': 'true' }); s.append(A.s('path', { d: q.p.map(l => { let d = ''; for (let i = 0; i < l.length; i += 2) d += (i ? 'L' : 'M') + l[i] + ' ' + l[i + 1]; return d + 'Z'; }).join('') })); g.append(h('span', null, s, q.n)); }); return g; };

/* ---------- 對外 ---------- */
function useStill() { R.mode = 'img'; if (cv) cv.remove(); if (!still) { still = h('img', { class: 'tw-still', alt: '' }); st.prepend(still); } still.src = 'tw/' + pose + '.webp?v=' + VER; ready = false; place(); arrange(); }
function size() {
  if (!st || !box) return; const w = st.clientWidth, hh = st.clientHeight; if (!w || !hh) return; const d = soft ? 1 : Math.min(2, window.devicePixelRatio || 1), ch = w !== W || hh !== H || d !== dpr; W = w; H = hh; dpr = d;
  if (R.mode === 'gl') { if (ch) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } Object.assign(to, fit(pose)); if (fresh || ch) { cur.s = to.s; cur.x = to.x; cur.y = to.y; } fresh = false; kick(); }
  place(); arrange(); // 標籤要先看得到才量得到寬度
}
let going = null;
/* 放進某個框裡。opt：view 橫躺 lie｜直立 stand；pad 上右下左要留的空白；avoid 疊在上面的面板（選擇器），標籤不放到它底下；marks [{id, county, t, s, st, open}] */
R.mount = function (el, opt) {
  box = el; pose = opt.view || 'lie'; pad = opt.pad || [0, 0, 0, 0]; avoid = opt.avoid || ''; to.az = POSE[pose].az; to.el = POSE[pose].el; to.hot = 0; to.dx = to.dy = to.px = to.py = 0;
  if (!st) { lab = h('div', { class: 'tw-l' }); st = h('div', { class: 'tw-s', role: 'group', 'aria-label': '立體臺灣：公聽會地點' }, lab, insets()); new ResizeObserver(size).observe(st); wire(); fresh = true; cur.az = to.az; cur.el = to.el; }
  st.dataset.v = pose; el.append(st); drawMarks(opt.marks || []);
  if (!going) going = start().catch(e => { console.warn('立體臺灣改用靜態圖', e && e.message); return false; }).then(ok => { if (ok) { R.mode = 'gl'; ready = true; st.prepend(cv); if (calm()) cur.g = 1; W = 0; size(); if (soft && W && slow()) useStill(); } else useStill(); });
  else if (R.mode === 'img') still.src = 'tw/' + pose + '.webp?v=' + VER;
  requestAnimationFrame(size);
};
/* 某個縣市升起來 */
R.hot = function (n) { const c = n && G.c[n]; to.hot = c ? c[0] : 0; marks.forEach(m => m.e.classList.toggle('on', !!n && m.county === n)); kick(); };
R.redraw = kick;
function wire() {
  let down = null; st.addEventListener('pointermove', e => { if (calm() || e.pointerType === 'touch' && !down) return; const r = st.getBoundingClientRect(); if (down) { to.dx = Math.max(-70, Math.min(70, down.dx + (e.clientX - down.x) * .28)); to.dy = Math.max(-16, Math.min(34, down.dy + (e.clientY - down.y) * .16)); } else { to.px = ((e.clientX - r.left) / r.width - .5) * 7; to.py = ((e.clientY - r.top) / r.height - .5) * 5; } kick(); });
  st.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button') || calm()) return; down = { x: e.clientX, y: e.clientY, dx: to.dx, dy: to.dy }; st.setPointerCapture(e.pointerId); st.classList.add('grab'); });
  const up = e => { if (down && e && e.pointerType === 'touch') { to.dx = to.dy = 0; kick(); } down = null; st.classList.remove('grab'); }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('pointerleave', () => { up(); to.px = to.py = to.dx = to.dy = 0; kick(); });
  new MutationObserver(kick).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
})();
