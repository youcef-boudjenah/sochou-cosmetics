// Moteur WebGL2 SOCHOÜ : mèches de cheveux + flacons, éclairés par des boîtes à lumière analytiques.
// Le même fichier rend le site (temps réel), les posts et les films (accumulation).

export const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f, jx = 0, jy = 0) { const t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[8] = jx; o[9] = jy; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  look(e, c, up = [0, 1, 0]) {
    const z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  },
  // translation, rotations Y puis X puis Z, échelle
  trs(t, ry = 0, rz = 0, s = 1, rx = 0) {
    const cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx);
    const R = [[cy, 0, sy], [sx * sy, cx, -sx * cy], [-cx * sy, sx, cx * cy]], P = [0, 1, 2].map(j => [cz * R[0][j] - sz * R[1][j], sz * R[0][j] + cz * R[1][j], R[2][j]]);
    return new Float32Array([...P[0].map(v => v * s), 0, ...P[1].map(v => v * s), 0, ...P[2].map(v => v * s), 0, ...t, 1]);
  },
};
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const rng = s => () => (s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), ((s ^ s >>> 14) >>> 0) / 4294967296);

export function program(gl, vs, fs) {
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;precision highp int;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { l: gl.getUniformLocation(p, a.name), t: a.type, n: a.size }; }
  return { p, u, use() { gl.useProgram(p); }, set(o) {
    let unit = 0;
    for (const k in o) { const x = u[k], v = o[k]; if (!x || v == null) continue;
      switch (x.t) {
        case gl.FLOAT: x.n > 1 ? gl.uniform1fv(x.l, v) : gl.uniform1f(x.l, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(x.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(x.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(x.l, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(x.l, false, v); break; case gl.INT: case gl.BOOL: gl.uniform1i(x.l, v); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(x.l, unit++); break;
      } }
  } };
}
export function texture(gl, src, o = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (src) { gl.texImage2D(gl.TEXTURE_2D, 0, o.r8 ? gl.R8 : gl.RGBA8, o.r8 ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); }
  else gl.texImage2D(gl.TEXTURE_2D, 0, o.i || gl.RGBA8, o.w, o.h, 0, o.f || gl.RGBA, o.t || gl.UNSIGNED_BYTE, o.data || null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, src ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const e = src && gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return t;
}
// réseau instable : cinq essais, de plus en plus espacés
export const image = (src, n = 0) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = n ? src + '?e=' + n : src; }).catch(e => { if (n > 4) throw e; return new Promise(ok => setTimeout(ok, 700 * 2 ** n)).then(() => image(src, n + 1)); });

const NOISE = `
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

/* ---------------------------------------------------------------- cheveux */
// Chaque cheveu est un ruban instancié. Forme : 0 = rideau vertical ; 1 = mèche qui suit un chemin (texture uPath).
const HAIR_VS = () => `
layout(location=0) in vec2 aUV; layout(location=1) in vec4 aS; layout(location=2) in vec4 aT;
uniform mat4 uVP,uModel; uniform vec3 uEye; uniform float uTime,uFrizz,uW,uTop,uBot,uClumps,uPull,uPix,uThick,uOpen,uOpenC,uWind,uDepth,uGrow,uTwist,uTaper,uSplit,uWave;
uniform vec4 uIron; uniform sampler2D uSmooth; uniform vec4 uSmoothBox; uniform bool uUseSmooth; uniform int uShape; uniform sampler2D uPath; uniform float uPathN; uniform vec2 uFrange; uniform float uDebut; uniform bool uFen; uniform vec4 uSw; uniform vec3 uHaut,uBoucle; // uHaut : axe fixe, pour une mèche qui s'enroule sans pincement
uniform float uBord; out float vSide; out float vAlpha; out vec2 vBord;
${NOISE}
#ifdef SOMMET
out vec3 vC;
${TEINTE}
#else
out vec3 vP; out vec3 vT; out vec4 vS; out float vV; out float vF; out float vClump;
#endif
float smoothAt(vec2 p){ float s=0.; if(uUseSmooth){ vec2 q=(p-uSmoothBox.xy)/uSmoothBox.zw; s=textureLod(uSmooth,q,0.).r; }
  // front de lissage : uIron = (axe 0:y 1:x, position, douceur, sens)
  if(uIron.z>0.){ float c=uIron.x<.5?p.y:p.x; float jag=(n1((uIron.x<.5?p.x:p.y)*7.)-.5)*uIron.z*.8; s=max(s,smoothstep(-uIron.z,uIron.z,(c-uIron.y+jag)*uIron.w)); }
  return clamp(s,0.,1.); }
float pathW(float v){ float x=clamp(v,0.,1.)*(uPathN-1.),i=floor(x); return mix(texelFetch(uPath,ivec2(int(i),0),0).w,texelFetch(uPath,ivec2(int(min(i+1.,uPathN-1.)),0),0).w,x-i); }
vec3 pathP(float v){ float x=clamp(v,0.,1.)*(uPathN-1.); float i=floor(x),f=x-i; vec3 a=texelFetch(uPath,ivec2(int(i),0),0).xyz,b=texelFetch(uPath,ivec2(int(min(i+1.,uPathN-1.)),0),0).xyz; return mix(a,b,f); }
float g_f;
vec3 strand(float v){
  float cid=floor(aS.x*uClumps+(aS.z-.5)*.7), a=h1(cid+3.7), b=h1(cid+91.3);
  float t=uTime;
  if(uShape==1){
    vec3 c=pathP(v), d=normalize(pathP(v+.006)-pathP(v-.006));
    vec3 up=uHaut.y>0.?uHaut:abs(d.z)>.9?vec3(1,0,0):vec3(0,0,1); vec3 X=normalize(cross(up,d)), Z=cross(d,X);
    float prof=mix(1.,smoothstep(0.,.10,v)*(1.-uTaper*smoothstep(.55,1.,v)),step(.001,uTaper));
    if(uFen){ float lo=(v-uDebut)/max(uGrow-uDebut,.001); prof=smoothstep(0.,.16,lo)*(1.-uTaper*smoothstep(.62,1.,lo)); } // uFen : la mèche glisse le long du chemin
    float ang=aS.x*6.2831+uTwist*v+ .5*sin(v*5.+a*6.28), r=sqrt(aS.y)*uW*prof*pathW(v)*(1.+.10*sin(v*9.+b*6.));
    float lis=smoothAt(c.xy), f=uFrizz*(1.-lis); g_f=f;
    r*=1.+f*(.35+1.6*pow(aT.x,6.)); vec2 s=vec2(cos(ang),sin(ang))*r;
    if(uBoucle.x>0.){ // uBoucle = rayon, tours (radians), resserrement : chaque mèche se referme et tourne en ressort
      float k=(1.-lis)*smoothstep(.03,.34,v), ca=(cid+.5)/uClumps*6.2831+uTwist*v, ph=uBoucle.y*v+a*6.2831+(aT.z-.5)*.7;
      vec2 m=vec2(cos(ca),sin(ca))*uW*prof*pathW(v)*(.30+.70*b);
      s=mix(s,m+(s-m)*(1.-uBoucle.z),k)+vec2(sin(ph),cos(ph))*uBoucle.x*k*(.65+.7*h1(cid+17.));
    }
    vec3 p=c+X*s.x+Z*s.y*uDepth;
    float w=uWave*(.7+.8*aS.w); float q=f*uW*(.08+.50*pow(aT.x,3.));
    p+=(X*sin(w*.31*v+a*6.28)+Z*cos(w*.27*v+a*9.))*f*uW*.28;
    p+=X*q*sin(w*v+aT.z*6.28)+Z*q*cos(w*v+aT.w*6.28);
    p+=X*uW*.05*sin(v*7.+t*.6+a*6.)*(uFen?prof:1.);
    return p;
  }
  float X=(aS.x-.5)*uW, layer=aS.y;
  float y=mix(uTop,uBot,v*(.93+.07*aT.y));
  float cx=((cid+.5)/uClumps-.5)*uW;
  float x=mix(X,cx+(X-cx)*.30,uPull*smoothstep(-.1,1.1,v)*(.35+.65*a));
  float wind=uWind;
  x+=(.085*sin(y*.85+X*.55+t*.32)+.040*sin(y*1.9-X*.9-t*.41+b*1.5))*wind;
  float z=(layer-.5)*uDepth + .10*sin(X*1.7+y*.6+t*.2)*uDepth*2.;
  z+=(.16*sin(y*1.25+.6+X*.3)+.05*sin(cid*2.4))*uDepth*1.4;
  if(uSw.x!=0.){ float q=pow(max(v,0.),uSw.w), ph=uSw.y-uSw.z*v+(aT.x-.5)*.16+(a-.5)*.22; x+=uSw.x*q*sin(ph); z+=uSw.x*.35*q*cos(ph); y+=abs(uSw.x)*.16*q*q*sin(ph)*sin(ph); }
  float f=uFrizz*(1.-smoothAt(vec2(x,y))); g_f=f;
  // ondulation par mèche, crêpage par cheveu, cheveux fous
  float w1=5.5+5.*b, ph=a*6.28+cid*1.7;
  x+=f*(.030+.040*a)*sin(w1*y+ph+t*.35+1.2*sin(y*1.7+ph));
  z+=f*.070*cos(w1*y+ph);
  float w2=12.+12.*aS.w, r=f*(.004+.030*aT.x*aT.x*aT.x);
  x+=r*sin(w2*y+aT.z*6.28+b*3.); z+=r*1.4*cos(w2*y+aT.z*6.28+b*3.);
  x+=f*(aT.z-.5)*.050*sin(y*(3.+4.*aT.w)+aT.x*30.);
  x+=f*.0035*sin(y*(26.+14.*aT.w)+aT.z*40.);
  float fly=smoothstep(.93,1.,aT.w); x+=f*fly*(.16*sin(y*2.7+aT.z*20.)+.05*sin(y*8.+aT.x*20.)); z+=f*fly*.30*aT.x;
  if(uOpen>0.){ // le rideau s'ouvre depuis uOpenC
    float s=X>=uOpenC?1.:-1., d=s*(x-uOpenC), hv=smoothstep(0.,1.,v);
    float gap=uOpen*(.42+.58*sin(hv*1.75))*(1.+.05*sin(y*2.+t*.5+s));
    float k=1.-uOpen*.13*hv; d=gap*uW*.5*(1.-.18*exp(-max(d,0.)*2.5)*sin(hv*3.14)) + d*max(k,.35);
    x=uOpenC+s*d; z+=uOpen*.10*exp(-max(d,0.)*1.2)*sin(hv*3.14);
  }
  return vec3(x,y,z);
}
void main(){
  float v=aUV.x*uGrow; float lg=uGrow-uDebut; if(uFrange.x+uFrange.y+uDebut>0.) v=mix(uDebut+lg*uFrange.x*sqrt(aS.w),uGrow-lg*uFrange.y*sqrt(aT.y),aUV.x); // bouts effilés : peu de cheveux vont jusqu'au bout
  float e=uShape==1&&v>.99?-.004:.004; // au bout du chemin, la tangente se prend en arrière
  vec3 q1=strand(v+e), q0=strand(v), p=q0;
  mat3 m=mat3(uModel); p=(uModel*vec4(p,1.)).xyz; vec3 T=normalize(m*(q1-q0))*sign(e);
  vec3 V=normalize(uEye-p); vec3 side=normalize(cross(T,V)+vec3(1e-5));
  float dist=length(uEye-p), px=uPix*dist, w=uThick*(.65+.7*aT.y)*(1.-.75*smoothstep(.82,1.,aUV.x)*(uShape==1?1.:.3))*(uFrange.x>0.?.2+.8*smoothstep(0.,.14,aUV.x):1.)*(uFen?smoothstep(0.,.07,aUV.x):1.);
  
#ifdef AVANT
  float hw=max(w,px*.3); vAlpha=1.; // les échantillons multiples donnent la finesse, sans mélange
#else
  float hw=max(w,px*.55); vAlpha=clamp(w/hw,.0,1.);
#endif

  p+=side*aUV.y*(hw+uBord*px);
  float cid=floor(aS.x*uClumps+(aS.z-.5)*.7), cf=fract(aS.x*uClumps+(aS.z-.5)*.7);
  float cl=(1.-pow(abs(cf*2.-1.),2.5))*(.75+.5*h1(cid+7.));
  vSide=aUV.y; vBord=vec2(aUV.y*(hw/px+uBord),hw/px);
#ifdef SOMMET
  vC=teinte(p,T,aS,aUV.x,g_f,cl);
#else
  vP=p; vT=T; vS=aS; vV=aUV.x; vF=g_f; vClump=cl;
#endif
  gl_Position=uVP*vec4(p,1.);
}`;
// Kajiya-Kay à deux reflets, masse plus sombre au fond et entre les mèches
const TEINTE = `
uniform vec3 uRoot,uTip,uSpecA,uSpecB,uL1,uL1c,uL2,uL2c,uL3,uL3c; uniform float uRough,uAmb,uExpo,uShape2,uOmbreK,uCreux; uniform vec4 uShade,uOmbre; uniform vec2 uFog;
vec3 teinte(vec3 P,vec3 T,vec4 S,float v,float f,float cl){
  f=clamp(f,0.,1.); vec3 V=normalize(uEye-P), n=V-dot(V,T)*T, N=normalize(n), c=vec3(0);
  float j=(S.z-.5)*mix(.13,.34,f)+(cl-.6)*.12, k=mix(1.,.20,f)*uRough, m=mix(1.,.26,f)*smoothstep(.12,.55,length(n));
  vec3 base=mix(uRoot,uTip,.55*S.z+.35*v); if(uShape2>.5) base+=vec3(.052,.025,.012)*max(smoothstep(.72,1.,v),1.-smoothstep(0.,.14,v)); // la lumière traverse les pointes fines
  vec3 Ta=normalize(T+N*(.05+j)), Tb=normalize(T+N*(-.11+j*1.5));
  for(int i=0;i<3;i++){
    vec3 lc=i==0?uL1c:i==1?uL2c:uL3c; if(lc.x+lc.y<=0.) continue;
    vec3 L=normalize((i==0?uL1:i==1?uL2:uL3)-P), H=normalize(L+V); float tl=dot(T,L), a=dot(Ta,H), b=dot(Tb,H);
    float d=sqrt(max(0.,1.-tl*tl))*(.25+.75*max(0.,dot(N,L)));
    c+=lc*(base*d*1.6+(uSpecA*pow(max(0.,1.-a*a),(i==0?340.:i==1?210.:420.)*k)*(.25+.75*S.w)+uSpecB*pow(max(0.,1.-b*b),(i==0?85.:60.)*k)*(.35+.65*S.z))*m);
  }
  float occ=uShape2>.5? mix(.10,1.,smoothstep(.0,1.,S.y))*(.55+.45*cl) : mix(.06,1.,pow(S.y,uCreux))*(.34+.66*cl);
  c=c*occ*(.70+.60*n1(S.x*4000.+v*70.))+base*uAmb*occ;
  c*=mix(1.,smoothstep(uShade.x,uShade.y,P.x),uShade.z); // assombrit le côté du texte
  if(uOmbreK>0.){ vec2 q=(P.xy-uOmbre.xy)/uOmbre.zw; c*=1.-uOmbreK*exp(-pow(dot(q,q),1.6)); } // objet posé devant
  return c*uExpo*smoothstep(uFog.x,uFog.y,P.z);
}`;
const HAIR_FS = `
in float vSide; in float vAlpha; in vec2 vBord; out vec4 o; uniform float uFade,uBord;
#ifdef SOMMET
in vec3 vC;
#else
in vec3 vP; in vec3 vT; in vec4 vS; in float vV; in float vF; in float vClump; uniform vec3 uEye;
${NOISE}
${TEINTE}
#endif
void main(){
#ifdef SOMMET
  vec3 c=vC;
#else
  vec3 c=teinte(vP,normalize(vT),vS,vV,vF,vClump);
#endif
  float a=vAlpha*uFade; if(uBord>0.) a*=clamp(vBord.y+.5-abs(vBord.x),0.,1.); // bord adouci quand le multi-échantillonnage est coupé
  o=vec4(c*(.80+.20*(1.-vSide*vSide))*a,a);
}`;

// avant : brins opaques, du premier plan vers le fond ; la carte saute ce qui est caché (2,5 fois plus rapide). Demande le multi-échantillonnage.
export function Hair(gl, count, seg = 40, seed = 7, sommet = false, avant = false) {
  const D = (sommet ? '#define SOMMET\n' : '') + (avant ? '#define AVANT\n' : ''), pr = (gl.meches ||= {})[D] ||= program(gl, D + HAIR_VS(), D + HAIR_FS), R = rng(seed), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const uv = new Float32Array((seg + 1) * 4); for (let i = 0; i <= seg; i++) uv.set([i / seg * .995, -1, i / seg * .995, 1], i * 4);
  const buf = (d, l, s, div) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, div); };
  buf(uv, 0, 2, 0);
  const S = new Float32Array(count * 4), T = new Float32Array(count * 4);
  // sinon du fond vers l'avant : les bords mélangés restent fins
  const g = .6180339887; let x = R();
  for (let i = 0; i < count; i++) { x = (x + g) % 1; const u = (x + (R() - .5) * 24 / count + 1) % 1, k = (i + R()) / count; S.set([u, avant ? 1 - k : k, R(), R()], i * 4); T.set([R(), R(), R(), R()], i * 4); }
  buf(S, 1, 4, 1); buf(T, 2, 4, 1); gl.bindVertexArray(null);
  const blank = texture(gl, null, { w: 1, h: 1, data: new Uint8Array(4) });
  const def = { uModel: M4.trs([0, 0, 0]), uTime: 0, uFrizz: 1, uW: 4, uTop: 1.6, uBot: -1.6, uClumps: 46, uPull: .5, uPix: .001, uBord: 0, uThick: .0016, uOpen: 0, uOpenC: 0, uWind: 1, uDepth: .3, uGrow: 1, uTwist: 0, uTaper: 0, uSplit: 0, uWave: 34,
    uIron: [0, 0, 0, 1], uSmooth: blank, uSmoothBox: [0, 0, 1, 1], uUseSmooth: false, uShape: 0, uShape2: 0, uPath: blank, uPathN: 2, uHaut: [0, 0, 0], uBoucle: [0, 0, 0], uFrange: [0, 0], uDebut: 0, uFen: false, uSw: [0, 0, 0, 1.5],
    uRoot: [.0060, .0034, .0024], uTip: [.025, .0132, .0078], uSpecA: [.65, .455, .275], uSpecB: [.225, .115, .055], uL1: [-1.0, 1.7, 3.4], uL1c: [1, .95, .88], uL2: [2.8, -2.2, 2.6], uL2c: [.26, .16, .09], uL3: [0, 9, -9], uL3c: [0, 0, 0],
    uRough: 1, uAmb: .35, uExpo: 1, uFade: 1, uShade: [0, 1, 0, 0], uOmbre: [0, 0, 1, 1], uOmbreK: 0, uFog: [-99, -98], uCreux: 1.6 }; // uCreux : à quelle vitesse la masse s'assombrit derrière les premiers cheveux
  return { count, draw(o, n = count) {
    pr.use(); pr.set({ ...def, ...o, uShape2: o.uShape || 0 }); gl.bindVertexArray(vao);
    gl.enable(gl.DEPTH_TEST); avant ? gl.disable(gl.BLEND) : gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (seg + 1) * 2, n); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  } };
}
export function pathTexture(gl, pts) { const d = new Float32Array(pts.length * 4); pts.forEach((p, i) => d.set([p[0], p[1], p[2] || 0, p[3] ?? 1], i * 4)); const t = texture(gl, null, { w: pts.length, h: 1, i: gl.RGBA32F, t: gl.FLOAT, data: d }); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; }

/* ---------------------------------------------------------------- flacons */
// Studio analytique : des boîtes à lumière définies en azimut / élévation, floutées par la rugosité.
const STUDIO = `
uniform vec4 uBox[6]; uniform vec4 uBoxC[6]; uniform vec3 uSky,uGround;
float win(float x,float h,float b){return smoothstep(-h-b,-h+b,x)*(1.-smoothstep(h-b,h+b,x));}
vec3 studio(vec3 d,float r){
  float az=atan(d.x,d.z), el=asin(clamp(d.y,-1.,1.)); vec3 c=mix(uGround,uSky,smoothstep(-.6-r,.8+r,d.y));
  for(int i=0;i<6;i++){ vec4 b=uBox[i]; if(uBoxC[i].a<=0.) continue; float da=az-b.x; da-=6.28318*floor((da+3.14159)/6.28318); float bl=uBoxC[i].a+r*.9;
    float wide=b.y/(b.y+r*.55); c+=uBoxC[i].rgb*win(da,b.y,bl)*win(el-b.z,b.w,bl)*mix(1.,wide,.8); }
  return c; }`;
const PROD_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in float aM;
uniform mat4 uVP,uModel; uniform float uMirror,uFloor; out vec3 vP,vN,vL; out vec2 vUV; out float vM;
void main(){ vec4 p=uModel*vec4(aP,1.); vec3 n=mat3(uModel)*aN; if(uMirror>.5){p.y=2.*uFloor-p.y;n.y=-n.y;} vP=p.xyz; vN=n; vL=aP; vUV=aUV; vM=aM; gl_Position=uVP*p; }`;
const PROD_FS = `
in vec3 vP,vN,vL; in vec2 vUV; in float vM; out vec4 o;
uniform vec3 uEye,uGold,uInk; uniform sampler2D uLabel; uniform float uExpo,uFade,uMirror,uFloor,uFoil,uFoilRough,uGloss,uWrap,uMirrorFade; ${STUDIO}${NOISE}
void main(){
  vec3 N=normalize(vN), V=normalize(uEye-vP); if(dot(N,V)<0.) N=-N; vec3 R=reflect(-V,N); float nv=clamp(dot(N,V),0.,1.), F=pow(1.-nv,5.);
  vec3 c; float a=1.;
  if(vM>.5&&vM<1.5){ // métal doré du bouchon
    vec3 g=studio(R,.05); c=g*mix(uGold,vec3(1.),F*.7)+uGold*.012;
  } else if(vM>1.5&&vM<2.5){ // étiquette satinée + dorure à chaud
    vec2 q=vec2((vUV.x-.5)*uWrap+.5,vUV.y); vec3 L=textureGrad(uLabel,q,dFdx(q),dFdy(q)).rgb; float yl=min(L.r,L.g), foil=yl-min(yl,L.b); vec3 pr=max(L-foil*vec3(1,1,0),0.); pr*=pr;
    vec3 sat=mix(studio(R,.42)*(.016+.26*F),studio(R,.05)*(.042+.80*F),uGloss); vec3 ink=uInk*(.25+.75*nv)+pr*(.30+.55*nv)+sat;
    float gr=n2(vUV*vec2(5200.,2600.)); vec3 Rf=reflect(-V,normalize(N+vec3(gr-.5,h2(vUV*913.)-.5,0.)*.05));
    vec3 fo=uGold*(uFoil*(.45+.55*nv)*(.9+.2*gr)+studio(Rf,uFoilRough)*.95);
    c=mix(ink,fo,foil);
  } else { // plastique noir brillant
    c=studio(R,.045)*(.042+.80*F)+uInk*.35*nv; if(vM>2.5) c*=.10;
  }
  if(uMirror>.5){ float d=clamp((uFloor-vP.y)*uMirrorFade,0.,1.); a*=(1.-d)*(1.-d)*.38; }
  o=vec4(c*uExpo*a*uFade,uMirror>.5?a*uFade:uFade);
}`;
// profil : liste de segments {m: matière, pts: [[rayon, y]...]} ; normales calculées par segment.
export function Product(gl, segs, label, o = {}) {
  const pr = program(gl, PROD_VS, PROD_FS), N = o.sides || 128, P = [], NN = [], UV = [], MM = [], I = [];
  for (const s of segs) {
    if (s.rows) { const q = P.length / 3; s.rows.forEach(([a, b, n], i) => { P.push(...a, ...b); NN.push(...n, ...n); UV.push(0, 0, 0, 0); MM.push(s.m, s.m); if (i) { const k = q + i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); continue; }
    const p = s.pts, base = P.length / 3, y0 = s.uv ? s.uv[0] : 0, y1 = s.uv ? s.uv[1] : 1;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (s.flip) { nx = -nx; ny = -ny; }
      for (let k = 0; k <= N; k++) {
        const t = k / N * Math.PI * 2 - Math.PI, sx = Math.sin(t), cz = Math.cos(t); let y = p[i][1]; if (s.def) y = s.def(p[i][0] * sx, y, p[i][0] * cz, i);
        P.push(p[i][0] * sx, y, p[i][0] * cz); NN.push(nx * sx, ny, nx * cz); UV.push(k / N, (y1 - p[i][1]) / (y1 - y0)); MM.push(s.m);
      }
    }
    for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < N; k++) { const q = base + i * (N + 1) + k; I.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); }
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  [[P, 3], [NN, 3], [UV, 2], [MM, 1]].forEach(([d, s], l) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 0, 0); });
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.STATIC_DRAW); gl.bindVertexArray(null);
  const def = { uGold: [1, .565, .215], uInk: [.0065, .0055, .005], uLabel: label, uExpo: 1, uFade: 1, uMirror: 0, uFloor: 0, uMirrorFade: 1.1, uGloss: o.gloss || 0, uWrap: o.wrap || 1, uFoil: .34, uFoilRough: .16, uSky: [.16, .135, .11], uGround: [.05, .035, .025] };
  return { draw(u) {
    const L = u.lights || STUDIO_LIGHTS(); const bx = new Float32Array(24), bc = new Float32Array(24); L.forEach((b, i) => { bx.set(b.slice(0, 4), i * 4); bc.set([b[4][0] * b[5], b[4][1] * b[5], b[4][2] * b[5], b[6] ?? .06], i * 4); });
    pr.use(); pr.set({ ...def, ...u }); gl.uniform4fv(pr.u.uBox.l, bx); gl.uniform4fv(pr.u.uBoxC.l, bc);
    gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (u.uMirror || (u.uFade ?? 1) < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  } };
}
// [azimut, demi-largeur, élévation, demi-hauteur, couleur, intensité, flou]
export const STUDIO_LIGHTS = (sweep = null, k = 1) => [
  [-1.02, .40, .10, .95, [1, .97, .92], 1.15 * k, .10], [1.10, .46, .10, .95, [1, .95, .88], 1.05 * k, .10],
  [-2.30, .16, .1, 1.1, [1, .84, .64], 1.9 * k, .07], [2.30, .16, .1, 1.1, [1, .84, .64], 1.9 * k, .07],
  [0, .30, 1.15, .20, [1, .95, .9], 1.1 * k, .10], sweep || [0, .1, 0, .1, [0, 0, 0], 0, 0]];

/* Ombre douce d'une mèche posée devant un fond clair : le chemin, flouté une seule fois. P : [x, y, z, largeur] */
export function Ombre(gl, P, w, flou = .06) {
  const pr = (gl.ombre ||= program(gl, 'uniform mat4 uVP,uModel; uniform vec4 uBoite; out vec2 q; void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1); gl_Position=uVP*(uModel*vec4(uBoite.xy+q*uBoite.zw,0.,1.)); }', 'in vec2 q; out vec4 o; uniform sampler2D uT; uniform float uK; void main(){ o=vec4(0,0,0,texture(uT,q).a*uK); }'));
  const m = w * 1.6 + flou * 3, X = P.map(p => p[0]), Y = P.map(p => p[1]), x0 = Math.min(...X) - m, y0 = Math.min(...Y) - m, W = Math.max(...X) + m - x0, H = Math.max(...Y) + m - y0, k = 256 / Math.max(W, H), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = Math.ceil(W * k); c.height = Math.ceil(H * k); x.shadowColor = '#000'; x.shadowBlur = flou * k * 2; x.shadowOffsetX = 4096; x.lineCap = 'round';
  x.beginPath(); for (const p of P) { x.moveTo((p[0] - x0) * k - 4096, (p[1] - y0) * k); x.arc((p[0] - x0) * k - 4096, (p[1] - y0) * k, Math.max(.01, w * p[3] * k), 0, 6.2832); } x.fill();
  const t = texture(gl, c), vao = gl.createVertexArray();
  return { draw(u) { pr.use(); pr.set({ uModel: M4.trs([0, 0, 0]), uK: .3, ...u, uT: t, uBoite: [x0, y0, W, H] }); gl.bindVertexArray(vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); gl.bindVertexArray(null); } };
}

/* Ombre de contact sur le sol (y = 0) sous un objet de rayon 1. */
export function Shadow(gl) {
  const pr = program(gl, 'uniform mat4 uVP,uModel; out vec2 q; void main(){ vec2 c[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1)); q=c[gl_VertexID]*5.; gl_Position=uVP*(uModel*vec4(q.x,.002,q.y,1.)); }', 'in vec2 q; out vec4 o; uniform float uK,uSoft; void main(){ float d=max(0.,length(q)-.86); o=vec4(0,0,0,uK*(.72*exp(-d*9./uSoft)+.28*exp(-d*1.7/uSoft))*smoothstep(5.,3.,length(q))); }');
  const vao = gl.createVertexArray();
  return { draw(u) { pr.use(); pr.set({ uK: .85, uSoft: 1, ...u }); gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); gl.bindVertexArray(null); } };
}

/* Flacon 250 ml, mesuré sur la photo officielle (rayon 156,5 px = 1). */
export function bottle250(gl, label) {
  const R = 156.5, Y = y => (1160 - y) / R, seg = [], X = r => r / R;
  const bot = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; bot.push([1 - .17 + .17 * Math.sin(a) - .004, .17 - .17 * Math.cos(a)]); }
  seg.push({ m: 0, pts: [[0, 0.02], [.6, 0.012], [.80, 0], ...bot, [.996, Y(1104)]] });
  seg.push({ m: 2, pts: [[1, Y(1103)], [1, Y(343)]], uv: [Y(1103), Y(343)] });
  // épaule : relevée sur la photo
  const sh = [[343, 156], [322, 156], [306, 153.5], [293, 149.5], [278, 142], [264, 134], [250, 121], [240, 109], [231, 98], [223, 88], [217, 78]].map(([y, r]) => [X(r) * .996, Y(y)]);
  const smoothSh = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * (sh.length - 1), k = Math.min(sh.length - 2, Math.floor(t)), f = t - k, g = (j, q) => sh[Math.max(0, Math.min(sh.length - 1, j))][q], cr = q => .5 * (2 * g(k, q) + (g(k + 1, q) - g(k - 1, q)) * f + (2 * g(k - 1, q) - 5 * g(k, q) + 4 * g(k + 1, q) - g(k + 2, q)) * f * f + (3 * g(k, q) - g(k - 1, q) - 3 * g(k + 1, q) + g(k + 2, q)) * f * f * f); smoothSh.push([cr(0), cr(1)]); }
  seg.push({ m: 0, pts: smoothSh }); seg.push({ m: 3, pts: [[.50, Y(224)], [.50, Y(205)]] });
  // bouchon doré « disc-top » : paroi cylindrique, dessus creusé d'une encoche
  const rc = 92.5 / R, top = Y(34), b0 = Y(214), w = .66 * rc, scoop = x => .222 * Math.pow(Math.max(0, 1 - (x / w) ** 2), .62);
  const cap = [[rc - .03, b0], [rc - .006, b0 + .008], [rc, b0 + .03]]; for (let i = 1; i <= 12; i++) cap.push([rc, b0 + .03 + (top - .016 - b0 - .03) * i / 12]); cap.push([rc - .003, top - .008], [rc - .009, top - .002], [rc - .016, top]);
  const sink = (x, y) => y - scoop(x) * Math.max(0, (y - b0) / (top - b0));
  seg.push({ m: 1, pts: cap, def: sink });
  // le dessus : bandes parallèles à l'encoche, calées sur les sommets de la paroi
  const rows = [], rr = rc - .016; for (let k = 0; k <= 80; k++) { const t = -Math.PI / 2 + k * Math.PI / 80, x = rr * Math.sin(t), z = rr * Math.cos(t), y = top - scoop(x), e = .003, d = (scoop(x + e) - scoop(x - e)) / (2 * e), l = Math.hypot(d, 1), n = [d / l, 1 / l, 0]; rows.push([[x, y, z], [x, y, -z], n]); }
  seg.push({ m: 1, rows });
  seg.push({ m: 3, pts: [[rc - .03, b0], [.45, b0]] });
  return Object.assign(Product(gl, seg, label, { sides: 160 }), { height: top });
}

/* Pot Bo.tox 1000 ml, mesuré sur la photo officielle (rayon 596 px = 1). */
export function jar(gl, label) {
  const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }), h = Math.PI / 2;
  const seg = [
    { m: 0, pts: [[0, .02], [.7, .02], [.84, 0], ...arc(.885, .11, .11, -h, 0, 14), [.997, .20]] },
    { m: 2, pts: [[1, .191], [1, 2.249]], uv: [.191, 2.249] },
    { m: 0, pts: [[.998, 2.24], [.998, 2.36], ...arc(.950, 2.36, .048, 0, h), [.90, 2.408]] },
    { m: 3, pts: [[.925, 2.40], [.925, 2.44]] },
    { m: 0, pts: [[.90, 2.424], ...arc(.952, 2.440, .016, -h, 0, 6), [.968, 2.72], ...arc(.916, 2.72, .052, 0, h, 12), [.90, 2.772], [.86, 2.766], [0, 2.766]] },
  ];
  return Object.assign(Product(gl, seg, label, { sides: 160, gloss: 1, wrap: 360 / 220 }), { height: 2.772 });
}

/* ---------------------------------------------------------------- image finale */
const POST_VS = `const vec2 q[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3)); out vec2 u; void main(){u=q[gl_VertexID]*.5+.5;gl_Position=vec4(q[gl_VertexID],0,1);}`;
const BLUR_FS = `in vec2 u; out vec4 o; uniform sampler2D uT; uniform vec2 uD; uniform float uTh; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-6;i<=6;i++){ float g=exp(-float(i*i)/14.); vec3 s=clamp(texture(uT,u+uD*float(i)).rgb,0.,1e3); if(uTh>0.) s*=smoothstep(uTh,uTh*2.4,max(s.r,max(s.g,s.b))); c+=s*g; w+=g; } o=vec4(c/w,1); }`;
const FIN_FS = `in vec2 u; out vec4 o; uniform sampler2D uT,uB,uB2; uniform float uBloom,uGrain,uSeed,uVig,uExpo,uSat; uniform vec3 uBg,uBgC; uniform vec4 uHalo; uniform float uAA; ${NOISE}
// contours adoucis d'après l'opacité quand le multi-échantillonnage est coupé : le texte des étiquettes reste net
vec4 lis(vec2 p){ vec4 m=texture(uT,p); if(uAA<.5) return m; vec2 e=1./vec2(textureSize(uT,0));
#define LU(x) (x).a
  float a=LU(texture(uT,p+e*vec2(-1,-1))),b=LU(texture(uT,p+e*vec2(1,-1))),c=LU(texture(uT,p+e*vec2(-1,1))),d=LU(texture(uT,p+e)),l=LU(m), lo=min(l,min(min(a,b),min(c,d))),hi=max(l,max(max(a,b),max(c,d)));
  if(hi-lo<.12) return m; vec2 r=vec2(-(a+b-c-d),a+c-b-d); r=clamp(r/(min(abs(r.x),abs(r.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*e;
  vec4 s=.5*(texture(uT,p-r/6.)+texture(uT,p+r/6.)), t=s*.5+.25*(texture(uT,p-r*.5)+texture(uT,p+r*.5)); float k=LU(t); return k<lo||k>hi?s:t; }
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec4 t=lis(u); vec2 hq=(u-uHalo.xy)/uHalo.zw; vec2 d=u-.5; float al=clamp(t.a,0.,1.), vi=(1.-uVig*smoothstep(.1,.9,dot(d,d)*2.))*uExpo; vec3 bl=(texture(uB,u).rgb*.55+texture(uB2,u).rgb*.45)*uBloom;
 // le fond et l'objet se mélangent après la courbe de tons : un cheveu garde sa finesse, même sur un fond clair
 vec3 c=mix(pow(aces((mix(uBg,uBgC,exp(-dot(hq,hq)))+bl)*vi),vec3(1./2.2)),pow(aces((t.rgb/max(t.a,.004)+bl)*vi),vec3(1./2.2)),al); float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,uSat);
 vec3 g=fract(vec3(gl_FragCoord.xyx)*.1031+uSeed*.137); g+=dot(g,g.yzx+33.33); c+=(fract((g.x+g.y)*g.z)-.5)*uGrain; o=vec4(c,1); }`;
// rendu léger, affichage net : chaque image calculée est décalée d'une fraction de pixel et remplit une grille plus fine
const TEMPS_FS = `in vec2 u; out vec4 o; uniform sampler2D uT,uH; uniform vec2 uJ; uniform float uK;
void main(){ vec2 R=vec2(textureSize(uT,0)),q=u*R-uJ,c=floor(q)+.5,d=q-c; float v=smoothstep(.3,.9,uK);
 vec4 n=clamp(mix(texelFetch(uT,ivec2(clamp(c,vec2(0),R-1.)),0),texture(uT,q/R),v),0.,1e3); o=mix(texture(uH,u),n,min(1.,uK*mix(1.6*exp(-3.*dot(d,d)),1.,v))); }`;
export function Stage(gl, w, h, { msaa = 4, half = true } = {}) {
  const hf = half && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), F = hf ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE];
  gl.getExtension('OES_texture_float_linear'); const blur = program(gl, POST_VS, BLUR_FS), fin = program(gl, POST_VS, FIN_FS), temps = program(gl, POST_VS, TEMPS_FS), copy = program(gl, POST_VS, 'in vec2 u; out vec4 o; uniform sampler2D uT; uniform float uK; void main(){o=texture(uT,u)*uK;}'), empty = gl.createVertexArray();
  let S = {}; const kill = [];
  const tgt = (w, h) => { const t = texture(gl, null, { w, h, i: F[0], t: F[1] }), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); kill.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w, h }; };
  const st = {
    // W, H : image calculée ; LW, LH : grille d'affichage
    resize(W, H, ech = msaa, LW = W, LH = H) {
      while (kill.length) kill.pop()(); S = { w: W, h: H, LW, LH }; const n = msaa = Math.min(ech, gl.getInternalformatParameter(gl.RENDERBUFFER, F[0], gl.SAMPLES)[0] || 0), rb = (d, f) => { gl.bindRenderbuffer(gl.RENDERBUFFER, d); n ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, W, H) : gl.renderbufferStorage(gl.RENDERBUFFER, f, W, H); };
      S.res = tgt(W, H); if (!n) { const d = gl.createRenderbuffer(); S.ms = S.res.f; gl.bindFramebuffer(gl.FRAMEBUFFER, S.ms); rb(d, gl.DEPTH_COMPONENT24); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); kill.push(() => gl.deleteRenderbuffer(d)); } else {
      S.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, S.ms); const c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
      rb(c, F[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      rb(d, gl.DEPTH_COMPONENT24); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      const ms = S.ms; kill.push(() => { gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(ms); }); }
      const q = Math.max(1, W >> 2), r = Math.max(1, H >> 2); S.a = tgt(q, r); S.b = tgt(q, r); S.c = tgt(q >> 2 || 1, r >> 2 || 1); S.d = tgt(q >> 2 || 1, r >> 2 || 1);
    },
    begin() { gl.bindFramebuffer(gl.FRAMEBUFFER, S.ms); gl.viewport(0, 0, S.w, S.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    // k = poids de la sous-image ; first efface l'accumulation
    accum(k, first) { S.acc ||= tgt(S.w, S.h); if (first) { gl.bindFramebuffer(gl.FRAMEBUFFER, S.acc.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } st.quad(copy, { uT: S.res.t, uK: k }, S.acc, true); return S.acc.t; },
    // j : décalage de la caméra en pixels ; k : part de la nouvelle image dans le mélange
    melange(j, k) { if (!S.m0) { S.m0 = tgt(S.LW, S.LH); S.m1 = tgt(S.LW, S.LH); k = 1; } [S.m0, S.m1] = [S.m1, S.m0]; st.quad(temps, { uT: S.res.t, uH: S.m1.t, uJ: j, uK: k }, S.m0); return S.m0.t; },
    resolve() { if (!msaa) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.res.f); gl.blitFramebuffer(0, 0, S.w, S.h, 0, 0, S.w, S.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); },
    quad(p, u, t, add) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); gl.disable(gl.DEPTH_TEST); add ? (gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE)) : gl.disable(gl.BLEND); p.use(); p.set(u); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.bindVertexArray(null); },
    finish(o = {}, src = S.res.t) {
      const u = { uBloom: .30, uGrain: .03, uSeed: 0, uVig: .5, uExpo: 1, uSat: 1.04, uBg: [.0030, .0022, .0018], uBgC: o.uBg || [.0030, .0022, .0018], uHalo: [.5, .5, .4, .4], uTh: .75, uAA: msaa ? 0 : 1, ...o };
      if (u.uBloom > 0) { st.quad(blur, { uT: src, uD: [1.3 / S.a.w, 0], uTh: u.uTh }, S.a); st.quad(blur, { uT: S.a.t, uD: [0, 1.3 / S.a.h], uTh: 0 }, S.b); st.quad(blur, { uT: S.b.t, uD: [1.6 / S.c.w, 0], uTh: 0 }, S.c); st.quad(blur, { uT: S.c.t, uD: [0, 1.6 / S.c.h], uTh: 0 }, S.d); }
      st.quad(fin, { uT: src, uB: S.b.t, uB2: S.d.t, ...u }, null);
    },
    get size() { return S; }, get ech() { return msaa; }, tgt,
  };
  st.resize(w, h); return st;
}
export function camera(eye, at, fov, w, h, jx = 0, jy = 0) { const P = M4.persp(fov, w / h, .05, 60, jx / w * 2, jy / h * 2); return { uVP: M4.mul(P, M4.look(eye, at)), uEye: eye, uPix: 2 * Math.tan(fov / 2) / h }; }
