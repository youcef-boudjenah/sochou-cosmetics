import { Stage, Hair, bottle250, jar, camera, texture, pathTexture, image, M4, STUDIO_LIGHTS } from './engine.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, euro = n => n.toFixed(2).replace('.', ',') + ' €';
const url = f => new URL('../img/' + f, import.meta.url).href;
const avance = el => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
const montre = (el, o, y = 0) => { el.style.visibility = o > .01 ? 'visible' : 'hidden'; el.style.opacity = o; el.style.transform = `translate3d(0,${y}px,0)`; };

/* ------------------------------------------------------------------ titres */
if (!calme) {
  const decoupe = h => {
    const mots = (h.dataset.texte ||= h.textContent.trim()).split(/ +/); h.setAttribute('aria-label', h.dataset.texte);
    h.innerHTML = mots.map(m => `<span aria-hidden="true">${m}</span>`).join(' '); const L = [];
    $$('span', h).forEach(s => { const t = s.offsetTop; if (!L.length || Math.abs(L.at(-1).t - t) > 4) L.push({ t, m: [] }); L.at(-1).m.push(s.textContent); });
    h.innerHTML = L.map((l, i) => `<span class="ligne" aria-hidden="true" style="--i:${i}"><span>${l.m.join(' ')}</span></span>`).join('');
  };
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('vu'), io.unobserve(e.target))), { rootMargin: '0px 0px -12% 0px' });
  document.fonts.ready.then(() => $$('[data-lignes]').forEach(h => { decoupe(h); io.observe(h); }));
  let lw = innerWidth; addEventListener('resize', () => { if (innerWidth !== lw) { lw = innerWidth; $$('[data-lignes]').forEach(decoupe); } });
}
const phrase = $('[data-mots]'); let mots = [];
if (!calme) { phrase.setAttribute('aria-label', phrase.textContent); phrase.innerHTML = phrase.textContent.split(' ').map(m => `<span aria-hidden="true">${m}</span>`).join(' '); mots = $$('span', phrase); }

/* ------------------------------------------------------- fils : du frisé au lisse */
class Fil {
  constructor(c, coul) { this.c = c; this.x = c.getContext('2d'); this.coul = coul; this.n = innerWidth < 900 ? 50 : 110; this.p = -1; this.g = Array.from({ length: this.n }, (_, i) => { const r = k => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); }; return { y: (i + r(0)) / this.n - .5, a: r(1), f: r(2), h: r(3), k: r(4) }; }); }
  trace(p) {
    const { c, x } = this, d = Math.min(devicePixelRatio, 2), W = c.clientWidth, H = c.clientHeight; if (Math.abs(p - this.p) < .002 && this.W === W || !W) return; this.p = p; this.W = W;
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); const front = mix(-.25, 1.2, p);
    const N = W < 900 ? 170 : 280, z = clamp(W / 1100, .42, 1);
    for (const g of this.g) {
      x.beginPath(); const m = Math.floor((g.y + .5) * 7), ph = m * 2.4;
      for (let i = 0; i <= N; i++) {
        const u = i / N, f = step(-.16, .16, u - front + (g.k - .5) * .14), b = H * .5 + g.y * H * mix(.15, .30, f) + Math.sin(u * 5 + g.y * 2) * H * .05;
        const y = b + f * H * (.060 * Math.sin(z * u * (17 + m * 1.7) + ph) + .026 * Math.sin(z * u * (34 + 22 * g.f) + g.h * 6.3) + .010 * Math.sin(z * u * (80 + 60 * g.a) + g.k * 6.3) + (g.a > .93 ? .15 : 0) * Math.sin(u * 11 + g.h * 9));
        i ? x.lineTo(u * W, y) : x.moveTo(0, y);
      }
      x.strokeStyle = this.coul(g); x.globalAlpha = .3 + .6 * g.k; x.lineWidth = .5 + g.a * .8; x.stroke();
    }
  }
}
const fils = [new Fil($('.manifeste .fil'), g => g.h > .8 ? '#C98B4E' : g.h > .45 ? '#6B3A1B' : '#2A170D'), new Fil($('.pied .fil'), g => g.h > .7 ? '#F6C68E' : g.h > .35 ? '#C98B4E' : '#6B3A1B')];

/* ---------------------------------------------------------------- scènes 3D */
const VH = 2 * Math.tan(.25) * 5, toile = $('#scene'), E = {}, GW = 72, GH = 40;
const chaleur = { s: new Float32Array(GW * GH), o: new Uint8Array(GW * GH), x: 9, y: 9, v: 0, dernier: -9, vu: false };
let gl, st, cheveux, niveau = 0, asp = 1, etroit = false, cadence = [];

// [densité affichée, densité calculée, brins, segments, échantillons], du plus beau au plus léger ; COUT : durée relative d'une image
const reglage = () => (innerWidth < 900 ? [[2.5, 2.5, 5200, 64, 4], [2.5, 1.9, 3800, 60, 4], [2.5, 1.6, 2800, 54, 0], [2.25, 1.2, 2000, 46, 0]] : [[1.5, 1.5, 8200, 76, 4], [1.5, 1.25, 5000, 68, 4], [1.5, 1, 3600, 64, 0], [1.25, .8, 2200, 48, 0]])[niveau], COUT = [1.6, 1, .5, .3];
const DIM = [1, 1], J = [0, 0]; // taille calculée ; décalage de la caméra, en fraction de pixel
function taille() {
  const w = document.documentElement.clientWidth, h = toile.clientHeight, [cap, calc, , , ms] = reglage(), a = Math.min(devicePixelRatio, cap), d = Math.min(a, calc);
  E.w = toile.clientWidth; E.h = h; asp = w / h; etroit = asp < .9; toile.width = Math.round(w * a); toile.height = Math.round(h * a); DIM[0] = Math.round(w * d); DIM[1] = Math.round(h * d); st.resize(...DIM, ms, toile.width, toile.height); E.ms = ms; E.bord = ms ? 0 : .5; place();
}
// hauteur où commence le texte, en part d'écran : sur téléphone, le produit tient au-dessus
function place() { E.duo = $('.duo h2').offsetTop / toile.clientHeight; E.fin = $('.botox-fin').offsetTop / toile.clientHeight; }
// trois vraies images chronométrées : la machine choisit elle-même son réglage
function etalonne() {
  const px = new Uint8Array(4), T = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); st.begin(); scenes[0].dessine(0, i / 60, .016); st.resolve(); st.finish({}, st.melange(J, 1)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - t0); }
  const ms = E.mesure = Math.min(...T.slice(1)) / COUT[niveau], n = COUT.findIndex(c => ms * c < 16), v = n < 0 ? 3 : n; if (v !== niveau) { niveau = v; taille(); densite(); }
}
function densite() { const [, , n, seg] = reglage(); cheveux = Hair(gl, n, seg, 7, true); E.meche = Hair(gl, Math.round(n * .45), 130, 5, true); }

function demarre() {
  gl = toile.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const info = gl?.getExtension('WEBGL_debug_renderer_info'), puce = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  if (!gl || calme || /swiftshader|llvmpipe|basic render/i.test(puce)) return gl = null, root.classList.add('sans-gl'), pret();
  if (innerWidth < 900 || /intel|iris|mali|adreno|powervr|radeon(\(tm\))? graphics/i.test(puce)) niveau = 1;
  try { st = Stage(gl, 4, 4, { msaa: 0 }); taille(); densite(); } catch (e) { console.info('3D indisponible', e.message); return gl = null, root.classList.add('sans-gl'), pret(); }
  E.lisse = texture(gl, null, { w: GW, h: GH, i: gl.R8, f: gl.RED, data: chaleur.o });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); etalonne(); document.fonts.ready.then(place);
  image(url('label1.webp')).then(async a => { const b = await image(url('label2.webp')); E.b1 = bottle250(gl, texture(gl, a)); E.b2 = bottle250(gl, texture(gl, b)); });
  root.classList.add('gl'); pret();
  toile.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.replace('gl', 'sans-gl'); gl = null; });
}
const depart = { t: null }; function pret() { const go = () => { root.classList.add('pret'); depart.t = performance.now(); }; root.classList.contains('intro') ? setTimeout(go, 1250) : requestAnimationFrame(go); sessionStorage.vu = 1; }

const suit = {}; const doux = (k, v, dt, q = 7) => suit[k] = suit[k] === undefined ? v : mix(suit[k], v, 1 - Math.exp(-dt * q));

/* le pointeur lisse la fibre ; sans geste, un passage de démonstration tourne à sa place */
addEventListener('pointermove', e => { chaleur.nx = (e.clientX / innerWidth * 2 - 1); chaleur.ny = 1 - e.clientY / innerHeight * 2; chaleur.dernier = performance.now() / 1000; if (!chaleur.vu && scrollY < innerHeight * .4 && depart.t) { chaleur.vu = true; setTimeout(() => $('.geste').classList.add('fait'), 1800); } }, { passive: true });
function lisseur(t, dt, vw, actif) {
  const c = chaleur, s = c.s; let x, y, pose = 0;
  if (actif && t - c.dernier < 1.2) { x = c.nx * vw / 2; y = c.ny * VH / 2; pose = 1; }
  else if (actif && t - c.dernier > 2.5) { const q = (t * .32) % 1, n = Math.floor(t * .32); x = etroit ? vw * (.30 * Math.sin(n * 2.4)) : vw * (.27 + .16 * Math.sin(n * 2.4)); y = mix(VH * .62, etroit ? -VH * .1 : -VH * .5, step(0, .8, q)); pose = q < .8 ? 1 : 0; if (q < .05) { c.x = x; c.y = y; } }
  if (pose) {
    if (c.x > 8) { c.x = x; c.y = y; } const nx = mix(c.x, x, 1 - Math.exp(-dt * 16)), ny = mix(c.y, y, 1 - Math.exp(-dt * 16)); c.v = mix(c.v, Math.min(1, Math.hypot(nx - c.x, ny - c.y) / dt * .5), .2); c.x = nx; c.y = ny;
  } else c.v *= .94;
  const rx = .17, ry = .26, baisse = Math.exp(-dt * .16);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i; let v = s[k] * baisse; const haut = j < GH - 1 ? s[k + GW] : 0; v = Math.max(v, haut * (1 - dt * 1.1)); // la chaleur descend le long de la mèche
    if (pose) { const dx = ((i + .5) / GW - .5) * vw * 1.1 - c.x, dy = ((j + .5) / GH - .5) * VH * 1.1 - c.y, d = dx * dx / (rx * rx) + dy * dy / (ry * ry); v = Math.max(v, Math.exp(-d * 1.4) * 1.15); }
    s[k] = v; c.o[k] = Math.min(255, v * 255);
  }
  gl.bindTexture(gl.TEXTURE_2D, E.lisse); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RED, gl.UNSIGNED_BYTE, c.o);
}
const balayage = (a, k = 3.2) => [a, .10, .1, 1.1, [1, .97, .9], k, .07];

const scenes = [
  { el: $('#accueil'), dessine(p, t, dt) {
    const vw = VH * asp, cam = camera([0, 0, 5], [0, 0, 0], .5, ...DIM, ...J), i = depart.t ? step(0, 2.6, (performance.now() - depart.t) / 1000) : 0;
    const o = step(.14, .60, p), tout = step(.02, .2, p), lum = step(0, .35, i); lisseur(t, dt, vw, p < .12 && i > .9);
    let halo = {};
    if (o > .002 && E.b2) {
      const bas = VH * (.5 - E.duo) * 1.09 + .11, haut = VH * (.5 - 78 / toile.clientHeight) * 1.09, s = etroit ? Math.min(.195, vw * .72 / 4.4, (haut - bas) / E.b1.height) : Math.min(.262, vw * .84 / 4.4), y = etroit ? Math.max(-.36, bas) : -1.0, r = mix(-.5, .26, step(.2, 1, p)), k = step(.02, .55, o), z = -.7 + .25 * o, X = (a, b) => [(a * Math.cos(r * .5) + b * Math.sin(r * .5)) * s, y, z + (b * Math.cos(r * .5) - a * Math.sin(r * .5)) * s];
      const L = STUDIO_LIGHTS(balayage(mix(-2.6, 2.2, step(.22, .95, p)))), u = { ...cam, uExpo: k, lights: L, uFloor: y, uMirrorFade: 4.2 };
      const A = M4.trs(X(-1.16, -.3), .16 + r, 0, s), B = M4.trs(X(1.14, .35), -.06 + r, 0, s);
      E.b1.draw({ ...u, uModel: A, uMirror: 1 }); E.b2.draw({ ...u, uModel: B, uMirror: 1 }); E.b1.draw({ ...u, uModel: A }); E.b2.draw({ ...u, uModel: B });
      halo = { uBgC: [.085 * k, .038 * k, .017 * k], uHalo: [.5, etroit ? .66 : .54, etroit ? .6 : .34, .46] };
    }
    if (p < .97) {
      const front = etroit ? [0, mix(-VH * .9, mix(-VH * .06, VH, tout), i), .30, -1] : [1, mix(-vw * .9, mix(-vw * .03, vw * .9, tout), i), .34, -1];
      cheveux.draw({ ...cam, uBord: E.bord, uTime: t, uFrizz: 1 - tout, uW: vw * 1.25, uTop: VH * .62, uBot: -VH * .62, uClumps: Math.round(vw * 9.6), uThick: .0021, uIron: front, uSmooth: E.lisse, uSmoothBox: [-vw * .55, -VH * .55, vw * 1.1, VH * 1.1], uUseSmooth: true,
        uOpen: o * 1.12, uExpo: lum * mix(1.12, .8, o), uL3: [chaleur.x, chaleur.y, .75], uL3c: [1.1 * chaleur.v, .72 * chaleur.v, .42 * chaleur.v], uShade: etroit ? [0, 1, 0, 0] : [-vw * .75, vw * .16, .62 * (1 - o), 0] });
    }
    const T = step(.02, .13, p), D = step(.52, .68, p);
    montre($('.hero-texte'), 1 - T, -90 * T); $('.hero .colle').style.setProperty('--voile', 1 - T); $('.geste').style.visibility = p > .03 ? 'hidden' : '';
    const d = $('.duo'); d.style.visibility = D > .01 ? 'visible' : 'hidden'; d.children[0].style.cssText = `opacity:${D};transform:translate3d(${etroit ? 0 : -60 * (1 - D)}px,${etroit ? -30 * (1 - D) : 0}px,0)`; d.children[1].style.cssText = `opacity:${D};transform:translate3d(${etroit ? 0 : 60 * (1 - D)}px,${etroit ? 30 * (1 - D) : 0}px,0)`;
    return halo;
  } },
  { el: $('#methode'), dessine(p, t, dt) {
    const vw = VH * asp, z = mix(4.2, 5, step(0, .3, p)), cam = camera([mix(-.25, .1, p), 0, z], [mix(-.12, 0, p), 0, 0], .5, ...DIM, ...J); lisseur(t, dt, vw, false);
    const mouille = step(.12, .2, p) * (1 - step(.62, .7, p)), chaud = step(.40, .5, p) * (1 - step(.6, .68, p)), Y = mix(VH * .75, -VH * .85, step(.63, .82, p)), fin = step(.8, .86, p);
    const f = mix(1, .7, step(.02, .2, p)) * mix(1, .75, step(.22, .4, p)) * mix(1, .8, step(.42, .58, p));
    const pos = [0, 1].map(i => { const d = .02 + i * .2, e = step(d - .02, d + .07, p), s = step(d + .155, d + .225, p); return [e * (1 - s), etroit ? 0 : (1 - e) * -VH * .9 + s * VH * .95, etroit ? (1 - e - s) * vw * 1.1 : 0]; }), dev = pos[0][0] > pos[1][0] ? 0 : 1, bx = (etroit ? 0 : vw * .19) + pos[dev][2], y0 = etroit ? .16 : -.02, by = y0 + pos[dev][1], bs = etroit ? .112 : .205;
    if (E.b2) [E.b1, E.b2].forEach((b, i) => pos[i][0] > .001 && b.draw({ ...cam, uModel: M4.trs([bx - pos[dev][2] + pos[i][2], y0 + pos[i][1] - 3.6 * bs, .85], mix(-.6, .5, step(.02 + i * .2, .24 + i * .2, p)), .05 + .02 * Math.sin(t * .8), bs), lights: STUDIO_LIGHTS(balayage(mix(-2, 2, step(.02 + i * .2, .22 + i * .2, p)))) }));
    cheveux.draw({ ...cam, uBord: E.bord, uTime: t, uFrizz: f, uOmbre: [bx + .05, by - .04, bs * 2.1, bs * 4.8], uOmbreK: .82 * pos[dev][0], uW: vw * 1.35, uTop: VH * .72, uBot: -VH * .72, uClumps: Math.round(vw * mix(9.6, 8.2, mouille)), uPull: mix(.5, .95, mouille), uThick: .0021, uIron: [0, Y, .12, 1],
      uRough: mix(1, 1.9, mouille), uRoot: [mix(.006, .0035, mouille), mix(.0034, .002, mouille), mix(.0024, .0015, mouille)], uL1: [mix(-1, .8, fin), mix(1.7, mix(1.9, .9, Math.sin(t * .5) * .5 + .5), fin), 3.4], uL1c: [mix(1, 1.25, chaud), mix(.95, .8, chaud), mix(.88, .5, chaud)],
      uL3: [vw * .2, Y + .06, .5], uL3c: (h => [1.7 * h, 1.1 * h, .6 * h])(step(.635, .66, p) * (1 - step(.79, .82, p))), uShade: etroit ? [0, 1, 0, 0] : [-vw * .8, vw * .12, .8, 0], uExpo: 1.1 });
    const fer = $('.fer'), v = step(.635, .655, p) * (1 - step(.79, .815, p)); fer.style.opacity = v; fer.style.transform = `translateY(${(.5 - Y / VH) * toile.clientHeight}px)`;
    $$('.gestes li').forEach((li, i) => { const a = i ? .02 + i * .2 : -.1, b = .02 + (i + 1) * .2, e = step(a, a + .035, p), s = i < 4 ? step(b - .035, b, p) : 0; montre(li, e * (1 - s), 60 * (1 - e) - 60 * s); });
    const m = Math.round(2700 * (1 - step(.45, .585, p))); $('.minuteur').textContent = `${String(m / 60 | 0).padStart(2, 0)}:${String(m % 60).padStart(2, 0)}`;
    $('.jauge').style.setProperty('--p', p); return {};
  } },
  { el: $('#botox'), avant() { E.pot ||= image(url('label-jar.webp')).then(i => E.pot = jar(gl, texture(gl, i))); E.voie ||= pathTexture(gl, Array.from({ length: 256 }, (_, i) => { const v = i / 255, a = -2.2 + v * 10.2, r = 1.34 + .9 * Math.abs(v * 2 - 1) ** 3 + .05 * Math.sin(v * 9); return [Math.sin(a) * r, -.35 + v * 3.6, Math.cos(a) * r]; })); }, dessine(p, t) {
    if (!E.pot?.draw) return {};
    // trois plans : macro sur la signature, pot entier qui tourne, retour de face
    const a = step(.04, .24, p), b = step(.24, .82, p), c = step(.8, .95, p), ry = mix(mix(.62, .1, a), -.34, b) + .46 * c + Math.sin(t * .4) * .02;
    const tf = 2 * Math.tan(.16), part = Math.min(2.772 / (tf * 21), E.fin - .15), Df = 2.772 / (part * tf), d2 = step(.72, .83, p); // au dernier plan, le pot remonte au-dessus du texte
    const dec = etroit ? 0 : -1.25, ey = mix(1.95, 1.75, a), dz = etroit ? mix(mix(7.4, 21, a), Df, d2) : mix(5.2, 11.4, a), hy = etroit ? mix(mix(1.05, .22, a), (Math.min(.532, E.fin - .035) - .5) * tf * Df, d2) : mix(1.62, 1.36, a), cam = camera([mix(etroit ? .1 : -.35, dec, a), ey, dz], [mix(etroit ? .1 : -1.05, dec, a), hy, 0], .32, ...DIM, ...J);
    const L = STUDIO_LIGHTS(balayage(mix(-2.4, 2.4, p) + Math.sin(t * .5) * .15, 3.4)), M = M4.trs([0, 0, 0], ry), k = step(0, .06, p) * .35 + .65, u = { ...cam, uModel: M, lights: L, uExpo: k };
    E.pot.draw({ ...u, uMirror: 1, uMirrorFade: 1.2 }); E.pot.draw(u);
    const pousse = step(.16, .5, p); // une mèche frisée s'enroule, puis se lisse soin après soin
    if (pousse > .01) E.meche.draw({ ...cam, uBord: E.bord, uModel: M4.trs([0, 0, 0], ry * .8 + p * .5), uShape: 1, uPath: E.voie, uPathN: 256, uW: .15, uDepth: .55, uTwist: 7, uTaper: 1, uFrizz: 1.15 * (1 - step(.34, .78, p)), uGrow: pousse, uClumps: 9, uThick: etroit ? .0042 : .0024, uTime: t, uExpo: 1.7, uL1: [-2.4, 4.2, 5], uL2: [4, .5, 4], uL2c: [.7, .46, .27], uAmb: .6 });
    const T = $('.botox-titre'), s = step(.15, .22, p); montre(T, 1 - s, -70 * s);
    $$('.actifs li').forEach((li, i) => { const d = .24 + i * .18, e = step(d, d + .05, p), q = step(d + .14, d + .18, p); montre(li, e * (1 - q), 0); li.style.transform = `translate3d(0,calc(${etroit ? '0%' : '-50%'} + ${70 * (1 - e) - 70 * q}px),0)`; });
    const f = $('.botox-fin'), e = step(.8, .88, p); montre(f, e, 0); f.style.transform = `translate3d(0,calc(${etroit ? '0%' : '-50%'} + ${60 * (1 - e)}px),0)`;
    return { uBgC: [.075, .034, .016], uHalo: [etroit ? .5 : mix(.5, .70, a), etroit ? .66 : .52, etroit ? .7 : .40, .52] };
  } },
];

/* ------------------------------------------------------------------ boucle */
const nav = $('.nav'), zones = $$('[data-nav]'), barre = $('.barre'), paroles = $$('.paroles blockquote'), manifeste = $('.manifeste'), pied = $('.pied'), grand = $('.grand-logo');
let py = scrollY, avantT = 0, nf = 0, derniere = null;
function defile() {
  const y = scrollY; if (Math.abs(y - py) > 6) { nav.classList.toggle('cachee', y > py && y > 300); py = y; }
  const z = zones.find(e => { const r = e.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; }); nav.classList.toggle('jour', z?.dataset.nav === 'jour' && !nav.dataset.menu); nav.classList.toggle('fond', !!z && !z.matches('.scene') && !nav.dataset.menu);
  const m0 = zones.find(e => { const r = e.getBoundingClientRect(); return r.top <= innerHeight * .8 && r.bottom > innerHeight * .8; }); barre.hidden = !m0 || !m0.matches('.resultats,.avis,.anissa,.rituels,.questions,.pro');
  const m = phrase.getBoundingClientRect(); if (mots.length && m.bottom > 0 && m.top < innerHeight) { const q = clamp((innerHeight * .82 - m.top) / (m.height + innerHeight * .28)); mots.forEach((s, i) => s.style.opacity = i / mots.length < q ? 1 : .14); }
  if (calme) { fils.forEach(f => f.trace(1)); return; }
  const f0 = fils[0].c.getBoundingClientRect(); if (f0.top < innerHeight && f0.bottom > 0) fils[0].trace(clamp((innerHeight - f0.top) / (innerHeight * .95 + f0.height * .3)));
  const f1 = fils[1].c.getBoundingClientRect(); if (f1.top < innerHeight && f1.bottom > 0) { const q = clamp((innerHeight - f1.top) / Math.max(1, pied.offsetHeight * .92)); fils[1].trace(q); grand.style.setProperty('--gx', q * 100 + '%'); }
  if (paroles[0].getBoundingClientRect().top < innerHeight && paroles.at(-1).getBoundingClientRect().bottom > 0) { let best = null, d = 1e9; for (const b of paroles) { const r = b.getBoundingClientRect(), e = Math.abs((r.top + r.bottom) / 2 - innerHeight * .5); if (e < d) d = e, best = b; } paroles.forEach(b => b.classList.toggle('actif', b === best)); }
}
function boucle(now) {
  requestAnimationFrame(boucle); const t = now / 1000, brut = t - avantT, dt = Math.min(.05, brut || .016); avantT = t; defile(); if (!gl) return;
  if (toile.clientWidth !== E.w || toile.clientHeight !== E.h) taille();
  let vu = false;
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect(); if (r.top < innerHeight * 2.5 && r.bottom > 0) s.avant?.();
    if (vu || r.top >= innerHeight || r.bottom <= 0) continue; vu = true;
    nf++; J[0] = nf * .7548776662 % 1 - .5; J[1] = nf * .5698402910 % 1 - .5;
    const p = doux(s.el.id, avance(s.el), dt, 9), k = s === derniere ? Math.max(1 - Math.exp(-dt * 11), Math.min(1, Math.abs(p - s.p) * 4000)) : 1; // au repos l'image s'affine, en mouvement rien ne traîne
     s.p = p; derniere = s;
    st.begin(); const f = s.dessine(p, t, dt); st.resolve(); st.finish({ uBloom: niveau > 1 ? 0 : .2, uGrain: .022, uSeed: (t * 60 | 0) % 97, uVig: .42, uAA: E.ms || k < .4 ? 0 : 1, ...f }, st.melange(J, k));
  }
  if (!vu) derniere = null;
  // qualité adaptée à la machine : on allège sous 45 images/s ; sinon une seconde mesure, une fois la page chargée, peut l'augmenter
  if (vu && depart.t && now - depart.t > 1500 && cadence.push(brut) === 50) { const m = cadence.sort((a, b) => a - b)[25]; cadence = []; if (m > .022 && niveau < 3) { niveau++; E.vue = 1; taille(); densite(); } else if (niveau && !E.vue) { E.vue = 1; etalonne(); } }
}
window.etat = () => ({ niveau, calcul: DIM.join('x'), ms: +E.mesure?.toFixed(1), w: toile.width, h: toile.height, brins: cheveux?.count });

/* -------------------------------------------------------------------- menu */
const menu = $('#menu'), bm = $('.nav-menu');
const ouvre = o => { menu.hidden = !o; bm.setAttribute('aria-expanded', o); bm.textContent = o ? 'Fermer' : 'Menu'; o ? nav.dataset.menu = 1 : delete nav.dataset.menu; document.body.style.overflow = o ? 'hidden' : ''; };
bm.onclick = () => ouvre(menu.hidden); menu.onclick = e => e.target.closest('a') && ouvre(false); addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { ouvre(false); bm.focus(); } });

/* ------------------------------------------------------------------ panier */
const P = {
  kit250: { n: 'Lissage d’Exception, kit 250\u00a0ml', p: 52.9, a: 56.9, v: 51569262100818, i: 'kit' }, kit1l: { n: 'Lissage d’Exception, kit 1\u00a0L', p: 189, a: 199.9, v: 51952973644114, i: 'kit' },
  botox: { n: 'Bo.tox capillaire, 1\u00a0L', p: 39.9, a: 45.9, v: 52786153718098, i: 'botox' }, trio: { n: 'Trio d’Exception', p: 91.8, a: 99.8, v: 53339522072914, i: 'trio' },
}, SEUIL = 85, tiroir = $('.panier');
let panier = {}; try { panier = JSON.parse(localStorage.sochou || '{}'); for (const k in panier) if (!P[k] || !(panier[k] > 0)) delete panier[k]; } catch { panier = {}; }
function affiche() {
  const ids = Object.keys(panier), nb = ids.reduce((s, k) => s + panier[k], 0), tot = ids.reduce((s, k) => s + panier[k] * P[k].p, 0), reste = SEUIL - tot;
  $('[data-nombre]').textContent = nb; $('[data-panier]').setAttribute('aria-label', `Panier, ${nb} article${nb > 1 ? 's' : ''}`);
  $('.port p').textContent = !nb ? 'Livraison offerte dès 85 € en point relais.' : reste > 0 ? `Plus que ${euro(reste)} pour la livraison offerte en point relais.` : 'La livraison en point relais est offerte.'; $('.port').style.setProperty('--p', clamp(tot / SEUIL));
  $('.articles').innerHTML = ids.map(k => `<li><img src="${url(P[k].i + '.webp')}" alt="" width="92" height="112"><b>${P[k].n}</b><span>${euro(P[k].p * panier[k])}</span><div class="qte"><button type="button" data-q="-1" data-k="${k}" aria-label="Retirer un ${P[k].n}">−</button><span>${panier[k]}</span><button type="button" data-q="1" data-k="${k}" aria-label="Ajouter un ${P[k].n}">+</button></div></li>`).join('') || '<li class="vide">Ton panier est vide.</li>';
  $('.total b').textContent = euro(tot); const c = $('[data-commande]'); nb ? (c.href = 'https://www.sochoucosmetics.com/cart/' + ids.map(k => P[k].v + ':' + panier[k]).join(','), c.removeAttribute('aria-disabled')) : (c.removeAttribute('href'), c.setAttribute('aria-disabled', true));
  try { localStorage.sochou = JSON.stringify(panier); } catch {}
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-ajout]'), q = e.target.closest('[data-q]');
  if (a) { panier[a.dataset.ajout] = (panier[a.dataset.ajout] || 0) + 1; affiche(); const b = $('.nav-panier'); b.classList.remove('plus'); void b.offsetWidth; b.classList.add('plus'); tiroir.open || tiroir.showModal(); }
  else if (q) { const k = q.dataset.k; panier[k] += +q.dataset.q; if (panier[k] < 1) delete panier[k]; affiche(); ($(`[data-k="${k}"][data-q="${q.dataset.q}"]`) || $('[data-ferme]')).focus(); }
  else if (e.target.closest('[data-panier]')) tiroir.showModal(); else if (e.target.closest('[data-ferme]') || e.target === tiroir) tiroir.close();
});
$$('[name=format]').forEach(r => r.onchange = () => { const k = r.value, v = r.closest('.volet'); $('[data-prix]', v).textContent = euro(P[k].p); $('[data-avant]', v).textContent = euro(P[k].a); $('[data-format]', v).dataset.ajout = k; });
affiche();

/* ------------------------------------------- volets : le produit tourne avec la souris */
if (matchMedia('(hover:hover)').matches && !calme) $$('[data-tour]').forEach(v => {
  let c, x, img, n = -1; const dessine = f => { if (f !== n && img) { n = f; x.drawImage(img, f % 4 * 900, (f / 4 | 0) * 1125, 900, 1125, 0, 0, 900, 1125); } };
  v.addEventListener('pointerenter', async () => { if (c) return; c = document.createElement('canvas'); c.width = 900; c.height = 1125; x = c.getContext('2d'); const i = await image(url(v.dataset.tour + '-tour.webp')); await i.decode(); img = i; $('.volet-image', v).append(c); dessine(6); });
  v.addEventListener('pointermove', e => { const r = v.getBoundingClientRect(); if (img) { v.classList.add('tourne'); dessine(clamp(Math.floor((e.clientX - r.left) / r.width * 12), 0, 11)); } }); v.addEventListener('pointerleave', () => v.classList.remove('tourne'));
});

/* --------------------------------------------------------- avant / après, vidéos */
$$('.aa input').forEach(i => { i.oninput = () => { i.dataset.fait = 1; i.parentNode.style.setProperty('--x', i.value + '%'); }; });
if (!calme) { const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const i = $('input', e.target), t0 = performance.now(); const f = n => { const t = clamp((n - t0) / 2200); if (i.dataset.fait) return; const v = 50 + 36 * Math.sin(t * 6.283) * (1 - t * .25); e.target.style.setProperty('--x', v + '%'); i.value = v; t < 1 && requestAnimationFrame(f); }; requestAnimationFrame(f); }), { threshold: .55 }); $$('.aa').forEach(a => io.observe(a)); }
const V = [['f07069bc3b7645bcb0268723ce76a494', 617, 'Longs cheveux châtains lisses et brillants, vus de dos'], ['69285c97571c429ca8664d18b409fc73', 620, 'Avant et après, de cheveux frisottés à lisses'], ['dc0eb8e0911d4ee78c7280e480d72da7', 614, 'Longs cheveux bruns lisses, vus de dos'], ['77ea522edac04080b50b6496f3c621ad', -1, 'Avant et après, longs cheveux noirs'], ['01adb768f8174ba1b04ba92dca63337a', 618, 'Avant et après, carré lisse'], ['afd3b50620bd4f7bacfa6275053ba82a', 612, 'Cheveux bruns lisses en mouvement'], ['d1a296ca7cca430399eb5ba59dccd607', -2, 'Après le soin, longs cheveux châtains souples'], ['014ab073456c4c13b328989f7e086481', 615, 'Carré auburn lisse au soleil']];
const bande = $('.bande'), CDN = 'https://cdn.shopify.com/', num = { '-1': '103176264', '-2': '103176263' }; let pause = calme;
bande.innerHTML = V.map(([id, n, d]) => `<video muted loop playsinline preload="none" aria-label="${d}" data-affiche="${CDN}s/files/1/0997/0135/8930/files/preview_images/${id}.thumbnail.0000000000_900x.jpg" data-src="${CDN}videos/c/vp/${id}/${id}.HD-1080p-2.5Mbps-${num[n] || '103182' + n}.mp4"></video>`).join('');
const films = $$('video', bande); { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.poster = e.target.dataset.affiche; io.unobserve(e.target); } }), { rootMargin: '900px' }); films.forEach(v => io.observe(v)); }
const joue = v => { v.src ||= v.dataset.src; v.play().catch(() => {}); };
const iv = new IntersectionObserver(es => es.forEach(e => { e.target.vu = e.isIntersecting; e.isIntersecting && !pause ? joue(e.target) : e.target.pause(); }), { threshold: .35 }); films.forEach(v => { iv.observe(v); });
const bp = $('[data-pause]'), etatPause = o => { pause = o; bp.textContent = o ? 'Lire les vidéos' : 'Mettre en pause'; bp.setAttribute('aria-pressed', o); films.forEach(v => v.vu && !o ? joue(v) : v.pause()); }; bp.onclick = () => etatPause(!pause); if (calme) etatPause(true);
const pas = d => bande.scrollBy({ left: d * (films[0].offsetWidth + 20) * 2, behavior: calme ? 'auto' : 'smooth' }); $('[data-recule]').onclick = () => pas(-1); $('[data-avance]').onclick = () => pas(1);
{ let x0 = null, s0; bande.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { x0 = e.clientX; s0 = bande.scrollLeft; } }); addEventListener('pointermove', e => { if (x0 !== null) { bande.classList.add('tire'); bande.scrollLeft = s0 - (e.clientX - x0); } }); addEventListener('pointerup', () => { x0 = null; bande.classList.remove('tire'); }); }

/* -------------------------------------------------------------- diagnostic */
const Q = [
  ['Tes cheveux, au naturel\u00a0?', ['Raides', 'Ondulés', 'Bouclés', 'Frisés ou crépus']],
  ['Ce qui t’agace le plus\u00a0?', ['Les frisottis', 'Ils sont secs, ils cassent', 'Le temps de coiffage', 'Ils sont ternes']],
  ['Une couleur en ce moment\u00a0?', ['Non', 'Oui, une coloration', 'Oui, une décoloration']],
  ['Tu veux surtout…', ['Les lisser pour plusieurs mois', 'Les réparer et les hydrater', 'Lisser, puis entretenir']],
], corps = $('.diag-corps'); let rep = [];
function question(foc = true) {
  const n = rep.length; if (n === Q.length) return resultat();
  corps.innerHTML = `<h3 tabindex="-1">${Q[n][0]}</h3><div class="choix">${Q[n][1].map((c, i) => `<button type="button" data-c="${i}">${c}</button>`).join('')}</div><div class="suivi" style="--q:${n / Q.length}"><span>${n + 1} sur ${Q.length}</span><i></i>${n ? '<button type="button" data-retour>Revenir</button>' : ''}</div>`;
  foc && $('h3', corps).focus({ preventScroll: true });
}
function resultat() {
  const [type, gene, couleur, but] = rep, k = ['kit250', 'botox', 'trio'][but], R = [];
  if (but === 0) R.push('Jusqu’à 4 mois de cheveux lisses, quand le protocole est respecté.'); if (but === 1) R.push('Kératine, acide hyaluronique, protéines de soie : le soin renforce la fibre et l’hydrate en profondeur.'); if (but === 2) R.push('Le lissage d’abord, puis une pose de Bo.tox par semaine pour l’entretenir.');
  if (gene === 0) R.push(but === 1 ? 'Le Bo.tox a un effet anti-frisottis.' : 'Les frisottis partent avec le lissage, même par temps humide selon nos clientes.'); if (gene === 1 && but !== 1) R.push('Si tes cheveux cassent, parles-en à Anissa avant de lisser.'); if (gene === 2) R.push(but === 1 ? 'Une pose de 30 minutes minimum, une fois par semaine.' : 'Ensuite, 5 minutes chrono le matin.');
  if (couleur === 1 && but !== 1) R.push('Coloration sans ammoniaque uniquement, 48 h d’écart de préférence. La couleur peut perdre 1 à 2 tons.'); if (couleur === 2) R.push(but === 1 ? 'Il convient aux cheveux décolorés.' : 'Cheveux décolorés : demande l’avis d’Anissa avant de lisser.'); if (type >= 2 && but !== 1) R.push('Sur cheveux bouclés ou frisés, travaille des mèches très fines au fer.');
  corps.innerHTML = `<div class="resultat"><img src="${url(P[k].i + '.webp')}" alt="${P[k].n}" width="1600" height="2000"><div><h3 tabindex="-1">${P[k].n}</h3><ul>${R.map(r => `<li>${r}</li>`).join('')}</ul><div class="prix">${euro(P[k].p)} <s>${euro(P[k].a)}</s></div><div class="actions"><button class="btn" type="button" data-ajout="${k}">Ajouter au panier</button><a class="lien" href="https://ma.sochoucosmetics.com/page-accueil" target="_blank" rel="noopener">Diagnostic complet offert</a></div><div class="suivi"><button type="button" data-reprise>Recommencer</button></div></div></div>`;
  $('h3', corps).focus({ preventScroll: true });
}
corps.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) { rep.push(+b.dataset.c); question(); } else if ('retour' in b.dataset) { rep.pop(); question(); } else if ('reprise' in b.dataset) { rep = []; question(); } };
question(false);

/* ----------------------------------------------------------------- rituels */
{ const s = $('.rituels'), im = $('.rituels-image'), ls = $$('li', s), on = i => { ls.forEach((l, j) => l.classList.toggle('vu', j === i)); im.classList.toggle('zoom', i >= 0); i >= 0 ? (s.style.setProperty('--t', ls[i].style.getPropertyValue('--t')), im.style.setProperty('--x', [83, 66, 50, 34, 17][i] + '%')) : s.style.removeProperty('--t'); };
  ls.forEach((l, i) => { l.onpointerenter = l.onfocus = l.onclick = () => on(i); }); $('ul', s).onpointerleave = () => on(-1); $('ul', s).addEventListener('focusout', () => on(-1)); }

demarre(); requestAnimationFrame(boucle);
