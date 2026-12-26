// Кожен кадр рахується з позиції гортання p (в екранах), тому рух назад точно дзеркалить рух уперед.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const story = $('.story'), cv = $('#cv'), ghost = $('#ghost'), frame = $('.frame'), dawn = $('.dawn'), top_ = $('#top'), morning = $('.morning');
const g = cv.getContext('2d'), gg = ghost.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const scenes = [...document.querySelectorAll('.scene')], labels = [...document.querySelectorAll('.labels span')], hint = $('.hint');

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const seg = (p, a, b) => smooth(clamp((p - a) / (b - a)));
const back = t => { t = clamp(t) - 1; return 1 + 2.1 * t * t * t + 1.1 * t * t; };
const kf = (p, k) => {
  if (p <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (p < k[i][0]) return lerp(k[i - 1][1], k[i][1], seg(p, k[i - 1][0], k[i][0]));
  return k[k.length - 1][1];
};
const rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/* ---------- картинки ---------- */
const load = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'img/' + n + '.webp'; });
// м'які краї, щоб кадр розчинявся в темряві кухні
function feather(img, l, t, r, b) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in';
  const w = c.width, h = c.height;
  const band = (gr, a, z) => { gr.addColorStop(0, 'rgba(0,0,0,' + (a ? 0 : 1) + ')'); if (a) { gr.addColorStop(a / 2, 'rgba(0,0,0,.5)'); gr.addColorStop(a, '#000'); } if (z) { gr.addColorStop(1 - z, '#000'); gr.addColorStop(1 - z / 2, 'rgba(0,0,0,.5)'); } gr.addColorStop(1, 'rgba(0,0,0,' + (z ? 0 : 1) + ')'); x.fillStyle = gr; x.fillRect(0, 0, w, h); };
  band(x.createLinearGradient(0, 0, w, 0), l, r); band(x.createLinearGradient(0, 0, 0, h), t, b);
  return c;
}
const pad = n => String(n).padStart(2, '0');
const I = {};

/* ---------- геометрія, у пікселях головного кадру 1536×1024 ---------- */
const WICK = [[597, 97], [639, 102], [768, 77], [893, 105], [937, 101]];
const TOP = { k: 600 / 1536, x: 464, y: 30 };                       // куди лягає великий план
const LY = [24, 442, 552, 690, 787, 929, 1011, 1140, 1216, 1338, 1410];   // верх вирізки в 5-layers
const LB = [424, 541, 680, 779, 921, 1005, 1133, 1209, 1328, 1404, 1520]; // низ шару там само
const HB = [372, 415, 472, 510, 565, 605, 658, 695, 742, 770, 808];       // де цей низ на цілому торті
const K0 = .758, K1 = .56;

let W, H, HF, dpr, u0, portrait, L;
const CAM = {
  wide: { x: [[0, 768]], y: [[0, 488], [1.5, 490], [2.5, 240], [3.2, 243], [3.9, 492], [5.4, 492], [6.2, 496], [8, 490], [9.4, 484]],
    z: [[0, .95], [1.5, 1], [2.5, 2.6], [3.2, 2.72], [3.9, 1], [4.6, 1.03], [5.1, 1.03], [5.6, 1], [8, .97], [9.4, 1.01]],
    fx: [[0, .63], [1.6, .63], [2.5, .67], [3.2, .67], [3.9, .56], [7.2, .56], [8, .63]], fy: [[0, .5]] },
  tall: { x: [[0, 768], [3.9, 768], [4.5, 868], [5.1, 868], [5.5, 768]], y: [[0, 512], [1.5, 512], [2.5, 226], [3.2, 218], [3.9, 512], [5.6, 512], [6.2, 500], [8, 512]],
    z: [[0, 1.06], [1.5, 1], [2.5, 1.74], [3.2, 1.86], [3.9, 1], [8, 1], [9.4, 1.05]],
    fx: [[0, .5], [5.5, .5], [6.2, .3], [7.2, .3], [7.9, .5]], fy: [[0, .355], [1.5, .355], [1.95, .43], [2.45, .36], [3.2, .36], [3.65, .43], [4.2, .355], [5.08, .355], [5.55, .45], [6.15, .35], [7.1, .35], [7.65, .45], [8.25, .355]] }
};
let cam;
const X = x => cam.ox + x * cam.u, Y = y => cam.oy + y * cam.u;
function setCam(p) {
  const c = CAM[portrait ? 'tall' : 'wide'], u = u0 * kf(p, c.z);
  cam = { u, ox: kf(p, c.fx) * W - kf(p, c.x) * u, oy: kf(p, c.fy) * HF - kf(p, c.y) * u };
}
const put = (img, x, y, w, h, a = 1) => { if (a <= 0) return; g.globalAlpha = a; g.drawImage(img, X(x), Y(y), w * cam.u, h * cam.u); g.globalAlpha = 1; };

/* ---------- світло, полум'я, дим ---------- */
const shade = document.createElement('canvas'), sg = shade.getContext('2d');
const dot = (rgb, mid = .35) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.35, `rgba(${rgb},${mid})`); r.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return c; };
const D = { warm: dot('255,150,62', .3), smoke: dot('214,200,190', .4), sugar: dot('255,248,235', .75), hole: dot('0,0,0', .62), white: dot('255,255,255', .3), dark: dot('8,3,1', .5) };
const blob = (d, x, y, rx, ry, a) => { if (a <= .003) return; g.globalAlpha = Math.min(1, a); g.drawImage(d, x - rx, y - ry, rx * 2, ry * 2); g.globalAlpha = 1; };
const flick = (i, t) => calm.matches ? 1 : 1 + .05 * Math.sin(t * 9.1 + i * 2) + .04 * Math.sin(t * 15.7 + i * 5) + .03 * Math.sin(t * 4.3 + i);

// запалені свічки: перша сама, решта від гортання; у другій сцені гаснуть, у п'ятій спалахують знову
const ORDER = [1, 3, 0, 4, 2];
function lit(i, p, intro) {
  const o = ORDER[i];
  const on = o ? seg(p, .06 + o * .13, .2 + o * .13) : seg(intro, .15, .5);
  return on * (1 - seg(p, 1.5 + o * .07, 1.58 + o * .07)) + seg(p, 8.08 + o * .07, 8.2 + o * .07);
}
function flame(i, a, t) {
  if (a < .01) return;
  const f = flick(i, t), s = cam.u * a * (1 + .35 * Math.sin(Math.PI * clamp(a))), x = X(WICK[i][0]), y = Y(WICK[i][1] + 11);
  const h = 43 * s * f, w = 7.6 * s, sway = calm.matches ? 0 : (Math.sin(t * 2.3 + i * 1.7) * 2.4 + Math.sin(t * 6.1 + i) * 1.1) * s;
  g.globalCompositeOperation = 'lighter';
  blob(D.warm, x, y - h * .4, 150 * s, 150 * s, .34 * f); blob(D.warm, x, y - h * .4, 42 * s, 50 * s, .6);
  g.globalCompositeOperation = 'source-over';
  const body = (hh, ww, st, al) => {
    const q = g.createLinearGradient(0, y, 0, y - hh); st.forEach(([k, c]) => q.addColorStop(k, c));
    g.fillStyle = q; g.globalAlpha = al * clamp(a * 2); g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x - ww * 1.35, y - hh * .12, x - ww * .95, y - hh * .5, x + sway, y - hh);
    g.bezierCurveTo(x + ww * .95, y - hh * .5, x + ww * 1.35, y - hh * .12, x, y); g.fill(); g.globalAlpha = 1;
  };
  g.shadowColor = 'rgba(255,140,40,.9)'; g.shadowBlur = 10 * s * dpr;
  body(h, w, [[0, 'rgba(90,120,255,.35)'], [.16, 'rgba(255,150,50,.85)'], [.6, '#ffb347'], [1, 'rgba(255,120,30,.55)']], .95);
  g.shadowBlur = 0;
  body(h * .7, w * .62, [[0, 'rgba(255,220,150,.2)'], [.3, '#fff3cf'], [.8, '#fffbe9'], [1, 'rgba(255,230,150,.6)']], 1);
}
function smoke(p, t) {
  WICK.forEach((w, i) => {
    const o = ORDER[i], a = seg(p, 1.55 + o * .07, 1.68 + o * .07) * (1 - seg(p, 2.35, 2.95)); if (a < .01) return;
    const x0 = X(w[0]), y0 = Y(w[1]);
    const rise = 200 * cam.u * seg(p, 1.55 + o * .07, 2 + o * .07), tt = calm.matches ? 0 : t;
    for (let k = 0; k < 44; k++) {
      const s = k / 44, q = 2 + s * 13;
      blob(D.smoke, x0 + (Math.sin(s * 7 - tt * 1.5 + i * 2) * 13 + Math.sin(s * 15 - tt * 2.2 + i) * 4) * s * cam.u, y0 - s * rise, q * cam.u, q * 1.5 * cam.u, a * .2 * (1 - s) * (1 - s * .4));
    }
  });
}
// темрява з теплими прогалинами навколо кожного вогника
function light(p, t, intro) {
  const amb = kf(p, [[0, .95], [.9, .5], [1.5, .42], [2.1, .22], [2.6, .04], [3.3, .04], [4.2, .16], [5.1, .16], [5.6, .05], [7.9, .05], [8.1, .34], [8.7, .3], [9.4, .06]]);
  const k = 6, w = shade.width = Math.ceil(W / k), h = shade.height = Math.ceil(H / k);
  sg.fillStyle = `rgba(13,6,3,${amb})`; sg.fillRect(0, 0, w, h);
  sg.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { if (a < .01) return; sg.globalAlpha = Math.min(1, a); sg.drawImage(D.hole, (X(x) - r * cam.u) / k, (Y(y) - r * cam.u) / k, r * 2 * cam.u / k, r * 2 * cam.u / k); };
  WICK.forEach((c, i) => { const a = lit(i, p, intro); hole(c[0], c[1] + 130, 560 * (.42 + .58 * a) * flick(i, t), a * .62); });
  hole(790, 540, 560, seg(p, 4, 4.5) * (1 - seg(p, 5.1, 5.5)));
  sg.globalCompositeOperation = 'source-over'; sg.globalAlpha = 1;
  g.imageSmoothingEnabled = true; g.drawImage(shade, 0, 0, w * k, h * k);
}

/* ---------- сцени ---------- */
function wedge(p) {
  const s = seg(p, 3.92, 4.5) * (1 - seg(p, 5.08, 5.5)); if (s <= 0) return;
  put(I.cut, 0, 0, 1536, 1024, clamp(s * 25));
  const mix = seg(s, .1, .5), endX = portrait ? 1090 : 1140;
  const cx = lerp(778, endX, s), by = lerp(808, 908, s) - Math.sin(Math.PI * s) * 16;
  g.globalCompositeOperation = 'lighter'; blob(D.warm, X(776), Y(560), 190 * cam.u, 320 * cam.u, .2 * s); g.globalCompositeOperation = 'source-over';
  blob(D.dark, X(cx + 6), Y(lerp(812, 903, s)), 215 * cam.u, 34 * cam.u, s); blob(D.dark, X(cx - 6), Y(lerp(808, 899, s)), 165 * cam.u, 17 * cam.u, s);
  if (mix < 1) { // шматок з головного кадру, точно там, де він був
    const sx = lerp(1, .85, mix);
    g.save(); g.globalAlpha = 1 - seg(mix, .35, 1);
    g.translate(X(cx), Y(by)); g.scale(sx * cam.u, lerp(1, 1.06, s) * cam.u); g.translate(-778, -808);
    g.beginPath(); [[650, 294], [712, 276], [712, 236], [793, 236], [800, 272], [905, 298], [905, 793], [850, 802], [778, 807], [700, 804], [650, 797]].forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.clip();
    g.drawImage(I.cake, 0, 0); g.restore();
  }
  const k = lerp(.5, .575, s), w = 528 * k * lerp(.82, 1, mix), h = 1342 * k;
  put(I.slice, cx - w / 2, by - h * .988, w, h, seg(mix, 0, .6));
}
let anchors = [];
function layers(p, t, vel) {
  anchors = [];
  for (let i = 10; i >= 0; i--) {
    const a = clamp((p - 5.62 - i * .02) / .62), c = clamp((p - 7.12 - (10 - i) * .02) / .62);
    const e = back(a) * (1 - smooth(c)), k = lerp(K0, K1, e), land = Math.sin(Math.PI * clamp((c - .8) / .2)) * .05;
    const bot = lerp(HB[i], 500 + (LB[i] - 775) * K1, e) + e * ((calm.matches ? 0 : Math.sin(t * 1.15 + i * .7) * 3.2) + vel * (i - 4) * 5);
    const im = I.layer[i], w = im.width * k * (1 + land * .4), h = im.height * k * (1 - land), x = 766 - w / 2 + (i ? 0 : -8 * k);
    const y = bot - (LB[i] - LY[i]) * k * (1 - land);
    put(im, x + (calm.matches ? 0 : Math.sin(t * .8 + i * 1.3) * 2 * e), y, w, h);
    anchors[i] = { x, y, w, h, k, e };
  }
}
function crumbs(p, t) {
  const e = seg(p, 5.65, 6.4) * (1 - seg(p, 7.1, 7.8)), s = seg(p, 4, 4.7) * (1 - seg(p, 4.9, 5.4));
  for (let n = 0; n < 34; n++) {
    const a = e || s * (n < 12 ? 1 : 0); if (a < .01) continue;
    const side = rnd(n) - .5, drift = calm.matches ? 0 : Math.sin(t * .7 + n) * 6;
    const x = e ? 766 + side * lerp(380, 620, e) : lerp(900, 1010 + side * 110, s), y = e ? 230 + rnd(n + 50) * 620 + drift + 40 * (1 - e) : 420 + rnd(n + 9) * 430 * s, r = (1.2 + rnd(n + 80) * 3) * cam.u;
    g.save(); g.globalAlpha = a * .9; g.translate(X(x), Y(y)); g.rotate(n + p * 2.2); g.fillStyle = ['#d9a24e', '#b87428', '#f0cf8d'][n % 3];
    g.beginPath(); for (let q = 0; q < 6; q++) { const rr = r * (.6 + rnd(n * 7 + q) * .6); g.lineTo(Math.cos(q * 1.05) * rr, Math.sin(q * 1.05) * rr); } g.fill(); g.restore();
  }
}
function sugar(p, t) {
  const a = seg(p, 8.15, 8.7); if (a < .01) return;
  const n = portrait ? 150 : 300, tt = calm.matches ? 3 : t;
  for (let i = 0; i < n; i++) {
    const far = rnd(i + 3), v = .018 + far * .03, y = (rnd(i) + tt * v + p * .05 * (1 + far)) % 1, x = rnd(i + 400) * W + Math.sin(tt * .5 + i) * 22;
    const r = (i % 19 ? 1.3 + far * 2.8 : 7) * Math.max(.8, H / 1000);
    blob(D.sugar, x, y * H * 1.02, r, r, a * (i % 19 ? .75 : .13) * Math.min(1, y * 8) * (1 - Math.pow(y, 6)));
  }
}
const drip = document.createElement('canvas'), DX = 505, DW = 27; drip.width = 60; drip.height = 160;
function topShot(p, m) {
  if (m <= 0) return;
  const T = TOP, k = T.k; put(I.top, T.x, T.y, 1536 * k, 1024 * k, m);
  const flow = seg(p, 2.35, 3.25); // крапля карамелі: справжній патьок з того ж фото повзе вниз
  if (flow > 0) {
    const len = 130 * flow, x = drip.getContext('2d');
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, 60, 160); x.save(); x.beginPath(); x.roundRect(14, -40, DW, len + 40, [0, 0, DW / 2, DW / 2]); x.clip();
    x.drawImage(I.top, DX, 835 - 130, DW, 130, 14, len - 130, DW, 130); x.restore();
    x.globalCompositeOperation = 'destination-in'; const q = x.createLinearGradient(0, 2, 0, 24); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, '#000'); x.fillStyle = q; x.fillRect(0, 0, 60, 160);
    g.save(); g.shadowColor = 'rgba(70,25,0,.5)'; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2 * dpr; put(drip, T.x + (814 - 14 - DW / 2) * k, T.y + 698 * k, 60 * k, 160 * k, m); g.restore();
  }
  g.globalCompositeOperation = 'lighter'; // блиск пробігає вишнями
  [[537, 580, 34, 38], [870, 565, 28, 28], [1060, 590, 34, 32], [430, 540, 26, 20], [815, 700, 40, 14]].forEach(([x, y, a, b], i) => {
    const s = Math.exp(-Math.pow((p - 2.45 - i * .15) / .16, 2)); blob(D.white, X(T.x + x * k), Y(T.y + y * k), a * k * cam.u * 1.7, b * k * cam.u * 1.7, s * .55 * m);
  });
  g.globalCompositeOperation = 'source-over';
}
function drawLabels(p) {
  // [шар, де точка: частка ширини й висоти]
  const at = [[0, .872, .2], [0, .8, .6], [1, .86, .35], [4, .9, .62], [5, .8, .62]];
  at.forEach(([l, fx, fy], n) => {
    const el = labels[n], a = seg(p, 6.15 + n * .06, 6.42 + n * .06) * (1 - seg(p, 6.98, 7.12));
    el.style.opacity = a; if (a <= 0 || !anchors[l]) return;
    const q = anchors[l], x = X(q.x + q.w * fx), y = Y(q.y + q.h * fy);
    const lx = portrait ? W * .585 : X(1010), end = lerp(x, lx - 8, a);
    g.globalAlpha = a; g.strokeStyle = '#f1cf9f'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(end, y); g.stroke();
    g.fillStyle = '#ffe2b8'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); g.globalAlpha = 1;
    el.style.transform = `translate(${lx}px,${y}px) translateY(-54%)`;
  });
}
function draw(p, t, vel, intro) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#1a0e08'; g.fillRect(0, 0, W, H);
  setCam(p);
  const apart = p > 5.5 && p < 8.12, whole = 1 - seg(p, 5.5, 5.64) + seg(p, 7.96, 8.1), m = seg(p, 2.02, 2.42) * (1 - seg(p, 3.32, 3.66));
  if (apart) { put(I.stand, 0, 0, 1536, 1024, 1); const d = seg(p, 5.66, 6.3) * (1 - seg(p, 7.2, 7.8)) * .74; g.fillStyle = `rgba(20,10,5,${d})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; blob(D.warm, X(700), Y(480), 520 * cam.u, 620 * cam.u, d * .2); g.globalCompositeOperation = 'source-over'; layers(p, t, vel); }
  if (whole > 0) put(I.cake, 0, 0, 1536, 1024, whole);
  wedge(p); topShot(p, m); crumbs(p, t); light(p, t, intro);
  WICK.forEach((_, i) => flame(i, lit(i, p, intro), t));
  smoke(p, t); sugar(p, t); drawLabels(p);
}
function text(p, intro) {
  scenes.forEach((s, n) => {
    const a = +s.dataset.in, z = +s.dataset.out; let any = 0;
    [...s.children].forEach((c, i) => {
      const inn = n ? seg(p, a + i * .06, a + .28 + i * .06) : seg(intro, .35 + i * .12, .75 + i * .12), out = seg(p, z + i * .03, z + .22 + i * .03), o = inn * (1 - out);
      c.style.opacity = o; any = Math.max(any, o);
      c.style.transform = calm.matches ? '' : `translateY(${((1 - inn) * (34 + i * 16) - out * (46 - i * 8)).toFixed(1)}px)`;
    });
    s.style.visibility = any > .02 ? 'visible' : 'hidden';
  });
  hint.style.opacity = seg(intro, .8, 1) * (1 - seg(p, .05, .3));
}

/* ---------- цикл ---------- */
const REST = [1.05, 2.9, 4.75, 6.75, 9.1], CUTS = [1.6, 3.5, 5.5, 7.5]; // спокійна версія: п'ять нерухомих кадрів
let p = 0, last = 0, t0 = 0, calmK = -1, dirty = true;
const touch = matchMedia('(pointer:coarse)'), root = document.documentElement.style;
let lastW = 0;
function size() {
  // на телефоні клавіатура й панель адреси міняють лише висоту: сцени при цьому не перераховуємо
  if (touch.matches && innerWidth === lastW) return;
  lastW = innerWidth; root.removeProperty('--lvh'); root.removeProperty('--svh');
  if (touch.matches) { const l = cv.clientHeight, s = frame.clientHeight; root.setProperty('--lvh', l / 100 + 'px'); root.setProperty('--svh', s / 100 + 'px'); }
  W = cv.clientWidth; H = cv.clientHeight; HF = frame.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2, 2880 / W);
  portrait = W / HF < .85; u0 = portrait ? Math.min(HF * .53 / 920, W / 560) : HF / 1000;
  for (const c of [cv, ghost]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  L = (story.offsetHeight - H) / H; dirty = true;
}
const goal = () => clamp((scrollY - story.offsetTop) / H, 0, L);
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.2, (now - last) / 1000 || 0); last = now;
  const over = (scrollY - story.offsetTop) / H - L; // скільки сцени вже поїхало вгору
  top_.classList.toggle('on', scrollY > H * 1.3); top_.classList.toggle('light', over > .42); top_.classList.toggle('solid', over > .92);
  if (over > 1.02) return;
  const d = clamp(over / .7); dawn.style.opacity = d; morning.style.setProperty('--dawn', clamp(over / .3)); dawn.style.backgroundColor = `rgb(${lerp(206, 251, d)},${lerp(118, 243, d)},${lerp(58, 228, d)})`; frame.style.opacity = 1 - clamp(over / .4);
  const to = goal();
  if (calm.matches) {
    const k = CUTS.filter(c => to > c).length;
    if (k === calmK && !dirty) return;
    if (calmK >= 0 && k !== calmK && !dirty) { gg.clearRect(0, 0, ghost.width, ghost.height); gg.drawImage(cv, 0, 0); ghost.style.transition = 'none'; ghost.style.opacity = 1; void ghost.offsetWidth; ghost.style.transition = ''; ghost.style.opacity = 0; }
    calmK = k; dirty = false; draw(REST[k], 0, 0, 1); text(REST[k], 1); return;
  }
  p += (to - p) * (1 - Math.exp(-dt * 6.5)); if (Math.abs(to - p) < .0004) p = to;
  const intro = p > .5 ? 1 : clamp((now - t0) / 2600);
  draw(p, now / 1000, clamp(to - p, -.8, .8), intro); text(p, intro);
}
Promise.all([load('1-cake'), load('2-top'), load('3-cut'), load('6-stand'), load('4-slice'), ...Array.from({ length: 11 }, (_, i) => load('5-layer-' + pad(i + 1)))]).then(([cake, top, cut, stand, slice, ...layer]) => {
  I.cake = feather(cake, .16, .06, .1, .1); I.cut = feather(cut, .16, .06, .1, .1); I.stand = feather(stand, .16, .06, .1, .1); I.top = feather(top, .14, .1, .12, .07);
  I.slice = slice; I.layer = layer;
  size(); addEventListener('resize', size); calm.addEventListener('change', () => { dirty = true; calmK = -1; });
  p = goal(); t0 = performance.now(); requestAnimationFrame(tick);
}).catch(() => { size(); text(0, 1); });
})();
