import { Stage, Hair, Ombre, bottle250, camera, texture, pathTexture, image, M4, STUDIO_LIGHTS } from './engine.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, euro = n => n.toFixed(2).replace('.', ',') + ' €';
const url = f => new URL('../img/' + f, import.meta.url).href;
const io3 = (a, b, x) => { x = clamp((x - a) / (b - a)); return x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2; };
// une scène haute d'un écran avance quand elle quitte l'écran, une plus haute pendant qu'elle reste épinglée
const avance = el => { const r = el.getBoundingClientRect(), h = r.height - innerHeight; return clamp(-r.top / (h > 1 ? h : r.height)); };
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

/* ---------------------------------------------------------------- scènes 3D */
const VH = 2 * Math.tan(.25) * 5, toile = $('#scene'), E = {}, GW = 72, GH = 40;
const chaleur = { s: new Float32Array(GW * GH), o: new Uint8Array(GW * GH), x: 9, y: 9, v: 0, dernier: -9, vu: false };
let gl, st, cheveux, niveau = 0, asp = 1, etroit = false, cadence = [];

// [densité affichée, densité calculée, brins, segments, échantillons], du plus beau au plus léger ; COUT : durée relative d'une image
const reglage = () => (innerWidth < 900 ? [[3, 2.5, 15000, 64, 4], [3, 1.9, 9500, 60, 4], [2.5, 1.6, 5600, 54, 4], [2.25, 1.2, 3000, 48, 4]] : [[2, 1.5, 26000, 76, 4], [1.5, 1.25, 16000, 70, 4], [1.5, 1, 8000, 60, 4], [1.25, .8, 3200, 48, 0]])[niveau], COUT = [1.6, 1, .65, .33];
const DIM = [1, 1], J = [0, 0]; // taille calculée ; décalage de la caméra, en fraction de pixel
function taille() {
  const w = document.documentElement.clientWidth, h = toile.clientHeight, [cap, calc, , , ms] = reglage(), a = Math.min(devicePixelRatio, cap), d = Math.min(a, calc);
  E.w = toile.clientWidth; E.h = h; asp = w / h; etroit = asp < .9; toile.width = Math.round(w * a); toile.height = Math.round(h * a); DIM[0] = Math.round(w * d); DIM[1] = Math.round(h * d); st.resize(...DIM, ms, toile.width, toile.height); E.ms = st.ech; E.bord = E.ms ? 0 : .5; E.liste = $('.etapes').offsetTop / h; E.matin = $('.matin').offsetTop / h; // sur téléphone, le flacon et le chiffre tiennent au-dessus du texte
}
// trois vraies images chronométrées : la machine choisit elle-même son réglage
function etalonne() {
  const px = new Uint8Array(4), T = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); st.begin(); scenes[0].dessine(0, i / 60, .016); st.resolve(); st.finish({}, st.melange(J, 1)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - t0); }
  const ms = E.mesure = Math.min(...T.slice(1)) / COUT[niveau], n = COUT.findIndex(c => ms * c < 16), v = n < 0 ? 3 : n; if (v !== niveau) { niveau = v; taille(); densite(); }
}
function densite() {
  const [, , n, seg] = reglage(), c = [1, .72, .5, .32][niveau]; E.brin = Math.min(.0026, .0021 * (8200 / n / (innerWidth < 900 ? 1.9 : 1)) ** .6);
  cheveux = Hair(gl, n, seg, 7, true, E.ms > 0); E.creux = E.ms ? clamp(n * E.brin / (VH * asp * 1.25), 1.6, 4.6) : 1.6; E.trait = Hair(gl, 3000 * c | 0, 104, 3, true); E.petit = Hair(gl, 1500 * c | 0, 72, 5, true); E.libres = Hair(gl, 110, 130, 21, true);
}
// couleur d'accueil au pixel près : l'inverse de la courbe de tons du moteur
const fond = h => [1, 3, 5].map(i => { const y = Math.min(.985, (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), a = 2.51 - 2.43 * y, b = .03 - .59 * y, k = -.14 * y; return (-b + Math.sqrt(b * b - 4 * a * k)) / (2 * a); });
const IVOIRE = fond('#F4EBDE'), NUIT = [.0030, .0022, .0018];
// courbe régulière qui passe par les points [x, y, z, largeur]
function spline(P, n) {
  const F = [], L = [0], g = i => P[clamp(i, 0, P.length - 1)], cr = (a, b, c, d, f) => a.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f));
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 40; k++) F.push(cr(g(i - 1), g(i), g(i + 1), g(i + 2), k / 40)); F.push(P.at(-1));
  for (let i = 1; i < F.length; i++) L.push(L[i - 1] + Math.hypot(...[0, 1, 2].map(k => F[i][k] - F[i - 1][k])));
  const o = []; let j = 0; for (let i = 0; i < n; i++) { const s = L.at(-1) * i / (n - 1); while (j < L.length - 2 && L[j + 1] < s) j++; const f = (s - L[j]) / ((L[j + 1] - L[j]) || 1); o.push(F[j].map((v, m) => v + (F[j + 1][m] - v) * f)); } o.long = L.at(-1); return o;
}
// une mèche prête à dessiner : son chemin et son ombre
const meche = (P, w, flou) => { const c = spline(P, 1024); return { t: pathTexture(gl, c), n: 1024, o: flou && Ombre(gl, c.filter((_, i) => i % 6 === 0), w, flou), long: c.long }; };
const SUR_CLAIR = { uShape: 1, uDepth: .55, uClumps: 9, uExpo: 1.42, uL2: [3, -1.2, 3], uL2c: [.62, .42, .26], uAmb: .8, uSpecA: [.74, .50, .30], uRoot: [.0072, .0038, .0026], uTip: [.032, .0158, .009] };
const chemin = m => ({ uPath: m.t, uPathN: m.n });

function demarre() {
  gl = toile.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const info = gl?.getExtension('WEBGL_debug_renderer_info'), puce = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  if (!gl || calme || /swiftshader|llvmpipe|basic render/i.test(puce)) return gl = null, root.classList.add('sans-gl'), pret();
  if (innerWidth < 900 || /intel|iris|mali|adreno|powervr|radeon(\(tm\))? graphics/i.test(puce)) niveau = 1;
  try { st = Stage(gl, 4, 4, { msaa: 0 }); taille(); densite(); } catch (e) { console.info('3D indisponible', e.message); return gl = null, root.classList.add('sans-gl'), pret(); }
  E.lisse = texture(gl, null, { w: GW, h: GH, i: gl.R8, f: gl.RED, data: chaleur.o });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); etalonne();
  image(url('label1.webp')).then(async a => { const b = await image(url('label2.webp')); E.b1 = bottle250(gl, texture(gl, a)); E.b2 = bottle250(gl, texture(gl, b)); });
  root.classList.add('gl'); pret();
  toile.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.replace('gl', 'sans-gl'); gl = null; });
}
const depart = { t: null }; function pret() { requestAnimationFrame(() => { root.classList.add('pret'); depart.t = performance.now(); }); }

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
const CUIVRE = { uL2: [-2.4, 1.5, 2.6], uL2c: [.95, .62, .36], uAmb: .5 }; // seconde lumière chaude : le frisé prend une couleur de cuivre
const balayage = (a, k = 3.2) => [a, .10, .1, 1.1, [1, .97, .9], k, .07];

// chiffres en cheveux : [x, y, z, largeur]
const CINQ = [[[-.205, .83, .0, .8], [-.250, .62, .0, .9], [-.300, .39, .01, .92], [-.325, .235, .0, .68], [-.245, .236, .02, .60], [-.05, .325, .05, .78], [.21, .290, .06, 1.10], [.40, .09, .05, 1.36], [.42, -.19, .03, 1.38], [.275, -.45, .02, 1.18], [.02, -.58, .02, .96], [-.24, -.56, .03, .72], [-.425, -.435, .05, .44], [-.475, -.30, .07, .13], [-.455, -.215, .08, .0]],
  [[-.345, .745, .10, .03], [-.25, .785, .14, .42], [-.07, .825, .16, 1.0], [.13, .795, .16, 1.22], [.33, .785, .15, .98], [.49, .855, .13, .42], [.555, .93, .12, .03]]];
const QUATRE = [[[.235, .95, .0, .04], [.16, .80, .0, .50], [.02, .57, .0, .74], [-.17, .28, .01, .82], [-.40, -.02, .0, .60], [-.475, -.135, .0, .46], [-.36, -.165, .02, .50], [-.08, -.135, .05, .76], [.24, -.150, .06, .82], [.50, -.11, .06, .46], [.61, -.04, .06, .02]],
  [[.255, .50, .12, .03], [.25, .36, .13, .56], [.24, .06, .14, .84], [.23, -.24, .13, .86], [.20, -.50, .12, .54], [.14, -.66, .12, .02]]];
function chiffre(cam, m, { X, Y, S, f, ry = 0, rz = 0, a = 1, d = 0, t, L }) {
  const u = { ...cam, ...SUR_CLAIR, uTime: t, uBord: E.bord, uW: .10, uFrizz: f, uWave: 17, uDebut: d, uL1: L, uThick: etroit ? .0011 : .0013, uModel: M4.trs([X, Y, 0], ry, rz, S) };
  return { ombre: () => m.forEach(c => c.o.draw({ ...cam, uK: .10 * a, uModel: M4.trs([X + .09 * S, Y - .12 * S, -.2], 0, rz, S) })), corps: () => { E.trait.draw({ ...u, ...chemin(m[0]), uTwist: 4.2, uFrange: [m === E.quatre ? .12 : .05, .12] }); E.petit.draw({ ...u, ...chemin(m[1]), uTwist: 1.5, uFrange: [.20, .20] }); E.libres.draw({ ...u, ...chemin(m[0]), uTwist: 3.4, uW: .122, uFrizz: f * .5 + .10, uFrange: [.02, .10] }); } };
}
const scenes = [
  { el: $('#accueil'), dessine(p, t, dt) { // en quittant l'accueil, toute la chevelure se lisse
    const vw = VH * asp, cam = camera([0, 0, 5], [0, 0, 0], .5, ...DIM, ...J), i = depart.t ? step(0, 2.6, (performance.now() - depart.t) / 1000) : 0, tout = step(.05, .7, p); lisseur(t, dt, vw, p < .3 && i > .9);
    const front = etroit ? [0, mix(-VH * .9, mix(-VH * .06, VH, tout), i), .30, -1] : [1, mix(-vw * .9, mix(-vw * .03, vw * .9, tout), i), .34, -1];
    cheveux.draw({ ...cam, uBord: E.bord, uTime: t, uFrizz: 1 - tout, uW: vw * 1.25, uTop: VH * .62, uBot: -VH * .62, uClumps: Math.round(vw * 9.6), uThick: E.brin, uCreux: E.creux, ...CUIVRE, uIron: front, uSmooth: E.lisse, uSmoothBox: [-vw * .55, -VH * .55, vw * 1.1, VH * 1.1], uUseSmooth: true,
      uExpo: 1.22 * step(0, .35, i), uL3: [chaleur.x, chaleur.y, .75], uL3c: [1.1 * chaleur.v, .72 * chaleur.v, .42 * chaleur.v], uShade: etroit ? [0, 1, 0, 0] : [-vw * .75, vw * .16, .62, 0] });
    return {};
  } },
  { el: $('#methode'), avant() { E.cinq ||= CINQ.map(P => meche(P, .10, .055)); E.quatre ||= QUATRE.map(P => meche(P, .10, .055)); }, dessine(q, t, dt) {
    q = q < .5 ? q * 1.2 : .6 + (q - .5) * .8; const p = Math.min(1, q / .715); // première moitié : les quatre gestes ; seconde : le rideau s'ouvre sur le matin
    const vw = VH * asp, z = mix(4.2, 5, step(0, .3, p)), cam = camera([mix(-.25, .1, p), 0, z], [mix(-.12, 0, p), 0, 0], .5, ...DIM, ...J); lisseur(t, dt, vw, false);
    const ouvre = io3(.615, .745, q), clair = step(.63, .70, q), mouille = step(.12, .2, p) * (1 - step(.62, .7, p)), chaud = step(.40, .5, p) * (1 - step(.6, .68, p)), Y = mix(VH * .75, -VH * .85, step(.63, .82, p)), fin = step(.8, .86, p);
    const f = mix(1, .7, step(.02, .2, p)) * mix(1, .75, step(.22, .4, p)) * mix(1, .8, step(.42, .58, p));
    const pos = [0, 1].map(i => { const d = .02 + i * .2, e = i ? step(d - .02, d + .05, p) : 1, s = step(d + .17, d + .23, p); return [e * (1 - s), etroit ? 0 : (1 - e) * -VH * .9 + s * VH * .95, etroit ? (1 - e - s) * vw * 1.1 : 0]; }), dev = pos[0][0] > pos[1][0] ? 0 : 1, bx = (etroit ? 0 : vw * .19) + pos[dev][2], libre = E.liste - .08, k = VH * (z - .85) / 5, y0 = etroit ? k * (.44 - libre / 2) : -.02, by = y0 + pos[dev][1], bs = etroit ? libre * VH * .67 / 7.2 : .205;
    if (E.b2) [E.b1, E.b2].forEach((b, i) => pos[i][0] > .001 && b.draw({ ...cam, uModel: M4.trs([bx - pos[dev][2] + pos[i][2], y0 + pos[i][1] - 3.6 * bs, .85], mix(-.6, .5, step(.02 + i * .2, .24 + i * .2, p)), .05 + .02 * Math.sin(t * .8), bs), lights: STUDIO_LIGHTS(balayage(mix(-2, 2, step(.02 + i * .2, .22 + i * .2, p)))) }));
    if (ouvre > .001) { // quarante-cinq devient cinq
      const c = io3(.795, .872, q), r = q * 40, bat = c > 0 ? 0 : Math.exp(-(r % 1) * 4) * step(.70, .73, q), rz = bat * .035 * (Math.floor(r) % 2 ? 1 : -1), tient = (E.matin - .06) * VH / 1.6, S4 = etroit ? Math.min(vw * .335, tient) : Math.min(.84, vw * .200), S5 = mix(S4, etroit ? Math.min(.60, vw * .46, tient) : Math.min(1.06, vw * .27), c), X = etroit ? 0 : -vw * .20, Y = s => (etroit ? VH * (.47 - E.matin / 2) : 0) - .17 * s, fr = mix(.66, 0, step(.80, .862, q)), L = [mix(-2.4, 2.2, step(.80, 1, q)), 2.4, 3.2], cam5 = camera([0, 0, 5], [0, 0, 0], .5, ...DIM, ...J);
      const c5 = chiffre(cam5, E.cinq, { X: mix(X + .61 * S4, etroit ? -.02 : -vw * .165, c), Y: Y(S5), S: S5, f: fr, rz: -rz, ry: c * mix(-.45, .30, step(.80, 1, q)), t, L }), c4 = c < 1 && chiffre(cam5, E.quatre, { X: X - .66 * S4 - vw * .55 * c * c, Y: Y(S4) + .10 * c, S: S4, f: fr + 1.2 * c, d: .98 * c, rz: rz + .35 * c, a: 1 - c, t, L });
      c4 && c4.ombre(); c5.ombre(); gl.clear(gl.DEPTH_BUFFER_BIT); c4 && c4.corps(); c5.corps(); gl.clear(gl.DEPTH_BUFFER_BIT);
      montre($('.matin'), step(.665, .705, q)); $('.matin').style.setProperty('--c', step(.81, .87, q)); $('.matin').style.setProperty('--f', step(.875, .92, q));
    } else montre($('.matin'), 0);
    this.el.dataset.nav = q > .69 ? 'jour' : 'nuit'; $('.methode .colle').style.setProperty('--voile', 1 - step(.60, .66, q)); montre($('.etapes'), 1 - step(.60, .64, q), -30 * step(.60, .64, q));
    if (ouvre < .999) cheveux.draw({ ...cam, uBord: E.bord, uTime: t, uOpen: ouvre * 1.12, uFrizz: f, uOmbre: [bx + .05, by - .04, bs * 2.1, bs * 4.8], uOmbreK: .82 * pos[dev][0], uW: vw * 1.35, uTop: VH * .72, uBot: -VH * .72, uClumps: Math.round(vw * mix(9.6, 8.2, mouille)), uPull: mix(.5, .95, mouille), uThick: E.brin, uCreux: E.creux, ...CUIVRE, uIron: [0, Y, .12, 1],
      uRough: mix(1, 1.9, mouille), uRoot: [mix(.006, .0035, mouille), mix(.0034, .002, mouille), mix(.0024, .0015, mouille)], uL1: [mix(-1, .8, fin), mix(1.7, mix(1.9, .9, Math.sin(t * .5) * .5 + .5), fin), 3.4], uL1c: [mix(1, 1.25, chaud), mix(.95, .8, chaud), mix(.88, .5, chaud)],
      uL3: [vw * .2, Y + .06, .5], uL3c: (h => [1.7 * h, 1.1 * h, .6 * h])(step(.635, .66, p) * (1 - step(.79, .82, p))), uShade: etroit ? [0, 1, 0, 0] : [-vw * .8, vw * .12, .8, 0], uExpo: 1.1 });
    const fer = $('.fer'), v = step(.635, .655, p) * (1 - step(.79, .815, p)); fer.style.opacity = v; fer.style.transform = `translateY(${(.5 - Y / VH) * toile.clientHeight}px)`;
    $$('.gestes li').forEach((li, i) => { const a = i ? .02 + i * .2 : -.1, b = i < 3 ? .02 + (i + 1) * .2 : 2; li.style.setProperty('--a', step(a - .02, a + .02, p) * (1 - step(b - .02, b + .02, p))); });
    const m = Math.round(2700 * (1 - step(.45, .585, p))); $('.minuteur').textContent = `${String(m / 60 | 0).padStart(2, 0)}:${String(m % 60).padStart(2, 0)}`;
    return clair ? { uBg: IVOIRE.map((v, i) => mix(NUIT[i], v, clair)), uBgC: IVOIRE.map((v, i) => mix(NUIT[i], v, clair)), uVig: .42 * (1 - clair), uBloom: .2 * (1 - clair), uSat: mix(1.04, 1, clair), uGrain: mix(.022, .012, clair) } : {};
  } },
];

/* ------------------------------------------------------------------ boucle */
const nav = $('.nav'), zones = $$('[data-nav]');
let py = scrollY, avantT = 0, nf = 0, derniere = null, essais = 0, apres = 0;
function defile() {
  const y = scrollY; if (Math.abs(y - py) > 6) { nav.classList.toggle('cachee', y > py && y > 300); py = y; }
  const z = zones.find(e => { const r = e.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; }); nav.classList.toggle('jour', z?.dataset.nav === 'jour' && !nav.dataset.menu); nav.classList.toggle('fond', !!z && !z.matches('.scene') && !nav.dataset.menu);
}
function boucle(now) {
  requestAnimationFrame(boucle); const t = now / 1000, brut = t - avantT, dt = Math.min(.05, brut || .016); avantT = t; defile(); if (!gl) return;
  if (toile.clientWidth !== E.w || toile.clientHeight !== E.h) taille();
  // qualité adaptée à la machine : on allège sous 45 images/s ; au calme, une nouvelle mesure peut l'augmenter (3 fois au plus)
  if (derniere && !E.fige && depart.t && now - depart.t > 1500 && cadence.push(brut) === 50) {
    const m = cadence.sort((a, b) => a - b)[25]; cadence = [];
    if (m > .022 && niveau < 3) { niveau++; apres = now + 5000; taille(); densite(); } else if (niveau && essais < 3 && now > apres) { essais++; apres = now + 5000; etalonne(); }
  }
  let vu = false;
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect(); if (r.top < innerHeight * 2.5 && r.bottom > 0) s.avant?.();
    if (vu || r.top >= innerHeight || r.bottom <= 0) continue; vu = true;
    nf++; J[0] = nf * .7548776662 % 1 - .5; J[1] = nf * .5698402910 % 1 - .5;
    const p = doux(s.el.id, avance(s.el), dt, 9), neuf = s !== derniere, bouge = Math.abs(p - s.p) * 4000; s.p = p;
    if (neuf) derniere = s;
    st.begin(); const f = s.dessine(p, t, dt), k = neuf ? 1 : Math.max(1 - Math.exp(-dt * 11), Math.min(1, bouge)); st.resolve(); // au repos l'image s'affine, en mouvement rien ne traîne
    st.finish({ uBloom: niveau > 1 ? 0 : .2, uGrain: .022, uSeed: (t * 60 | 0) % 97, uVig: .42, uAA: E.ms || k < .4 ? 0 : 1, ...f }, st.melange(J, k));
  }
  if (!vu) derniere = null;
}
window.etat = n => (n >= 0 && (niveau = n, E.fige = 1, taille(), densite()), { niveau, calcul: DIM.join('x'), ms: +E.mesure?.toFixed(1), w: toile.width, h: toile.height, brins: cheveux?.count });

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

/* ------------------------------------------------------------------ vidéos */
const V = [['f07069bc3b7645bcb0268723ce76a494', 617, 'Longs cheveux châtains lisses et brillants, vus de dos'], ['69285c97571c429ca8664d18b409fc73', 620, 'Avant et après, de cheveux frisottés à lisses'], ['dc0eb8e0911d4ee78c7280e480d72da7', 614, 'Longs cheveux bruns lisses, vus de dos'], ['77ea522edac04080b50b6496f3c621ad', -1, 'Avant et après, longs cheveux noirs'], ['01adb768f8174ba1b04ba92dca63337a', 618, 'Avant et après, carré lisse'], ['afd3b50620bd4f7bacfa6275053ba82a', 612, 'Cheveux bruns lisses en mouvement'], ['d1a296ca7cca430399eb5ba59dccd607', -2, 'Après le soin, longs cheveux châtains souples'], ['014ab073456c4c13b328989f7e086481', 615, 'Carré auburn lisse au soleil']];
const bande = $('.bande'), CDN = 'https://cdn.shopify.com/', num = { '-1': '103176264', '-2': '103176263' }; let pause = calme;
bande.innerHTML = V.map(([id, n, d]) => `<video muted loop playsinline preload="none" aria-label="${d}" data-affiche="${CDN}s/files/1/0997/0135/8930/files/preview_images/${id}.thumbnail.0000000000_900x.jpg" data-src="${CDN}videos/c/vp/${id}/${id}.HD-1080p-2.5Mbps-${num[n] || '103182' + n}.mp4"></video>`).join('');
const films = $$('video', bande); { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.poster = e.target.dataset.affiche; io.unobserve(e.target); } }), { rootMargin: '900px' }); films.forEach(v => io.observe(v)); }
const joue = v => { v.src ||= v.dataset.src; v.play().catch(() => {}); };
const iv = new IntersectionObserver(es => es.forEach(e => { e.target.vu = e.isIntersecting; e.isIntersecting && !pause ? joue(e.target) : e.target.pause(); }), { threshold: .35 }); films.forEach(v => { iv.observe(v); });
const bp = $('[data-pause]'), etatPause = o => { pause = o; bp.textContent = o ? 'Lire' : 'Pause'; bp.setAttribute('aria-label', o ? 'Lire les vidéos' : 'Mettre les vidéos en pause'); films.forEach(v => v.vu && !o ? joue(v) : v.pause()); }; bp.onclick = () => etatPause(!pause); if (calme) etatPause(true);
const pas = d => bande.scrollBy({ left: d * (films[0].offsetWidth + 20) * 2, behavior: calme ? 'auto' : 'smooth' }); $('[data-recule]').onclick = () => pas(-1); $('[data-avance]').onclick = () => pas(1);
{ let x0 = null, s0; bande.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { x0 = e.clientX; s0 = bande.scrollLeft; } }); addEventListener('pointermove', e => { if (x0 !== null) { bande.classList.add('tire'); bande.scrollLeft = s0 - (e.clientX - x0); } }); addEventListener('pointerup', () => { x0 = null; bande.classList.remove('tire'); }); }

demarre(); requestAnimationFrame(boucle);
