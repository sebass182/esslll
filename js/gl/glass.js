// World 1: the face → it breaks into one shard per song → the shards become the window of the cathedral.
import { THREE, GLSL, PHOTO } from './util.js';
import { tex, track, smooth, clamp, damp, lerp, unproject, photoGrid } from './util.js';
import { faceCells, windowCells, matchCorners, WIN } from './layout.js';

const K = 12; // corners per shard
const NAVE_A = .31, NAVE_B = .0345;                  // photo depth → metres (cathedral)
const FACE_A = .66, FACE_B = .666;                   // photo depth → metres (portrait)
export const WIN_POS = new THREE.Vector3(.085, 1.16, -27); // sill of the window in the world
const ST = { break: 4.15, land: 6.5 };               // scroll positions, in screens

const FACE_GLSL = /* glsl */`
uniform sampler2D tFace,tHi,tMaps,tCrack; uniform vec3 uLight; uniform float uKey,uAmb,uCrackOn,uPulse,uTime,uEyes,uHiOn;
float mapD(vec2 uv){ return texture2D(tMaps,uv*.5).r; }
vec3 shadeFace(vec2 uv, float k){
  vec3 base=texture2D(tFace,uv).rgb; vec2 h=(uv-vec2(.229167,.100446))/vec2(.426667,.571429);
  vec2 e=smoothstep(vec2(0.),vec2(.04),h)*smoothstep(vec2(0.),vec2(.04),1.-h); float hi=e.x*e.y*uHiOn; if(hi>0.) base=mix(base,texture2D(tHi,clamp(h,0.,1.)).rgb,hi);
  vec2 n2=vec2(texture2D(tMaps,uv*.5+vec2(.5,0.)).r,texture2D(tMaps,uv*.5+vec2(0.,.5)).r)*2.-1.; n2=clamp(n2,-.95,.95);
  vec3 n=normalize(vec3(n2*1.25,.75)); float m=texture2D(tMaps,uv*.5+vec2(.5,.5)).r;
  vec3 p=vec3((uv.x-.5)*1.339,.5-uv.y,0.), l=vec3((uLight.x-.5)*1.339,.5-uLight.y,uLight.z)-p; float d=length(l); l/=d;
  float att=1./(1.+pow(d/.36,3.2)); float dif=clamp(dot(n,l)*.85+.15,0.,1.);
  vec3 hv=normalize(l+vec3(0,0,1)); float sp=pow(max(dot(n,hv),0.),26.)*att;
  vec3 c=base*(uAmb+uKey*dif*att*3.1)+vec3(1.,.93,.82)*sp*(.05+base*1.6)*uKey*m;
  float cr=texture2D(tCrack,uv).r; float o=distance(uv*vec2(1.339,1.),vec2(.64,.35))*1.15+fbm(uv*9.)*.28; float on=smoothstep(o-.06,o+.10,uCrackOn*1.5);
  float fl=.72+.28*sin(uTime*2.3+uv.x*23.+uv.y*17.)+uPulse*.9; vec3 ember=mix(vec3(1.,.16,.015),vec3(1.,.52,.14),cr);
  c+=ember*cr*cr*on*fl*4.6; c+=vec3(1.,.22,.03)*on*.05*m*fl*smoothstep(.0,.4,cr+.2);
  vec2 q=uv*vec2(1.339,1.); float i1=smoothstep(.019,.007,distance(q,vec2(.6634,.3449))), i2=smoothstep(.018,.007,distance(q,vec2(.5166,.3895)));
  c+=base*vec3(1.,.42,.10)*(i1+i2)*uEyes*46.*fl+vec3(1.,.3,.04)*(i1+i2)*uEyes*.10;
  return c*k; }
`;

export async function createGlass(stage, SONGS, ATLAS) {
  const N = SONGS.length, m = stage.coarse ? '-m' : '', I = 'assets/img/', r = stage.renderer;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(35, 1, .05, 80);

  // ---------- pictures needed for the first screen
  const [tFace, tMaps, tCrack, tFaceBg, tLogo] = await Promise.all([
    tex(I + `face${m}.webp`, { renderer: r }), tex(I + `face-maps${m}.webp`, { srgb: false, mip: false, renderer: r }),
    tex(I + `face-cracks${m}.webp`, { srgb: false, renderer: r }), tex(I + 'face-bg.webp'), tex('assets/brand/logo-relief' + (m ? '-1024' : '') + '.png', { srgb: false, renderer: r })]);

  const F = { tFace: { value: tFace }, tHi: { value: tFace }, uHiOn: { value: 0 }, tMaps: { value: tMaps }, tCrack: { value: tCrack }, uLight: { value: new THREE.Vector3(.5, .3, .3) }, uKey: { value: 0 }, uAmb: { value: .02 }, uCrackOn: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uEyes: { value: 0 } };
  const PA = `${PHOTO.aspect.toFixed(5)}`, PT = `${PHOTO.T.toFixed(5)}`;

  const faceBg = new THREE.Mesh(photoGrid(1, 1), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { ...F, t: { value: tFaceBg } },
    vertexShader: `${GLSL} varying vec2 vUv; void main(){ vUv=uv; vec2 q=(uv-.5)*1.25+.5; gl_Position=projectionMatrix*viewMatrix*vec4(unproj(q,6.,${PT},${PA}),1.); }`,
    fragmentShader: `uniform sampler2D t; uniform vec3 uLight; uniform float uKey,uAmb; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; float d=distance(vUv*vec2(1.339,1.),uLight.xy*vec2(1.339,1.)); gl_FragColor=vec4(c*(uAmb*2.2+uKey*.55/(1.+d*d*7.)),1.); }` }));
  faceBg.frustumCulled = false; faceBg.renderOrder = 0; scene.add(faceBg);

  const face = new THREE.Mesh(photoGrid(220, 164), new THREE.ShaderMaterial({ transparent: true, uniforms: F,
    vertexShader: `${GLSL} uniform sampler2D tMaps; varying vec2 vUv; void main(){ vUv=uv; float d=texture2D(tMaps,uv*.5).r; float z=1./(d*${FACE_A}+${FACE_B}); gl_Position=projectionMatrix*viewMatrix*vec4(unproj(uv,z,${PT},${PA}),1.); }`,
    fragmentShader: `${GLSL} ${FACE_GLSL} varying vec2 vUv; void main(){ float a=smoothstep(.35,.75,texture2D(tMaps,vUv*.5+vec2(.5,.5)).r); if(a<.01) discard; vec3 c=shadeFace(vUv,1.); c*=smoothstep(1.,.86,vUv.y); gl_FragColor=vec4(c,a); }` }));
  face.frustumCulled = false; face.renderOrder = 1; scene.add(face);

  // ---------- gold logo, lit by the same light
  const logoU = { t: { value: tLogo }, uL: { value: new THREE.Vector3() }, uIn: { value: 0 }, uOut: { value: 0 }, uKey: F.uKey, uTime: F.uTime, uPulse: F.uPulse };
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: logoU,
    vertexShader: `varying vec2 vUv; varying vec2 vP; void main(){ vUv=vec2(uv.x,1.-uv.y); vec4 p=modelMatrix*vec4(position,1.); vP=p.xy; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `${GLSL} uniform sampler2D t; uniform vec3 uL; uniform float uIn,uOut,uKey,uTime,uPulse; varying vec2 vUv,vP;
      void main(){ vec4 s=texture2D(t,vUv); float a=s.a; if(a<.01) discard; vec3 n=normalize(vec3((s.rg*2.-1.)*1.15,.62));
        vec3 d=uL-vec3(vP,0.); float L=length(d); vec3 l=d/L; float at=1./(1.+pow(L/.85,2.)); vec3 hv=normalize(l+vec3(0,0,1));
        float df=max(dot(n,l),0.), sp=pow(max(dot(n,hv),0.),34.), sky=smoothstep(-.3,1.,n.y); float w=fbm(vUv*vec2(60.,26.));
        vec3 g=mix(vec3(.30,.175,.065),vec3(.86,.60,.27),.5+.5*n.y); vec3 c=g*(.16+.10*sky)+g*df*at*1.5+vec3(1.,.83,.52)*sp*at*2.1; c*=.82+.36*w; c*=.30+.70*clamp(uKey,0.,1.);
        float burn=fbm(vUv*vec2(16.,8.)+3.)*.75+s.b*.25; float e=smoothstep(uOut*1.25-.16,uOut*1.25,burn); float rim=e*(1.-smoothstep(uOut*1.25,uOut*1.25+.10,burn))*step(.001,uOut);
        c+=vec3(1.,.30,.05)*rim*5.; float i=smoothstep(uIn*1.4-.4,uIn*1.4,vUv.x+.12*noise(vUv*30.)); gl_FragColor=vec4(c,a*e*(1.-i)); }` }));
  const overlay = { scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1) }; overlay.scene.add(logo);

  // ---------- the shards: one per song
  const fc = faceCells(N), wc = windowCells(N), V = N * K * 3;
  const aA = new Float32Array(V * 2), aB = new Float32Array(V * 2), cA = new Float32Array(V * 2), cB = new Float32Array(V * 3), aH = new Float32Array(V * 2), aI = new Float32Array(V), aR = new Float32Array(V * 4);
  const order = wc.map((_, i) => i).sort((a, b) => Math.hypot((fc[a].c[0] - .46) * 1.34, fc[a].c[1] - .36) - Math.hypot((fc[b].c[0] - .46) * 1.34, fc[b].c[1] - .36)); const rank = []; order.forEach((id, k) => (rank[id] = k / N));
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  let v = 0;
  for (let i = 0; i < N; i++) {
    const A = matchCorners(fc[i].p.slice().reverse(), fc[i].c, K), B = matchCorners(wc[i].p, wc[i].c, K), R = Math.max(...B.map((b) => Math.hypot(b[0] - wc[i].c[0], b[1] - wc[i].c[1])));
    wc[i].R = R;
    for (let k = 0; k < K; k++) {
      const n = (k + 1) % K, dist = (p, q, c) => { const ex = q[0] - p[0], ey = q[1] - p[1], l = Math.hypot(ex, ey) || 1; return Math.abs((c[0] - p[0]) * ey - (c[1] - p[1]) * ex) / l; };
      const tri = [[fc[i].c, wc[i].c, dist(A[k], A[n], fc[i].c), dist(B[k], B[n], wc[i].c)], [A[k], B[k], 0, 0], [A[n], B[n], 0, 0]];
      for (const [a, b, ha, hb] of tri) {
        aA.set(a, v * 2); aB.set(b, v * 2); cA.set(fc[i].c, v * 2); cB.set([...wc[i].c, R], v * 3); aH.set([ha, hb], v * 2); aI[v] = i; aR.set([rnd(i, 1), rnd(i, 2), rnd(i, 3), rank[i]], v * 4); v++;
      }
    }
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
  for (const [n, a, s] of [['aA', aA, 2], ['aB', aB, 2], ['cA', cA, 2], ['cB', cB, 3], ['aH', aH, 2], ['aI', aI, 1], ['aR', aR, 4]]) sg.setAttribute(n, new THREE.BufferAttribute(a, s));
  const state = new Float32Array(N * 4), tState = new THREE.DataTexture(state, N, 1, THREE.RGBAFormat, THREE.FloatType); tState.needsUpdate = true;
  const SU = { ...F, tAtlas: { value: null }, tState: { value: tState }, uN: { value: N }, uCols: { value: ATLAS.cols }, uGrid: { value: new THREE.Vector2(ATLAS.size / ATLAS.tile, ATLAS.size / ATLAS.tile) }, uS: { value: 0 }, uSplit: { value: 0 }, uWin: { value: WIN_POS }, uCur: { value: new THREE.Vector3(0, -9, 0) }, uGlow: { value: 1 }, uTop: { value: 0 } };
  const shards = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: SU, side: THREE.DoubleSide, vertexShader: `${GLSL}
    attribute vec2 aA,aB,cA,aH; attribute vec3 cB; attribute float aI; attribute vec4 aR; uniform sampler2D tMaps,tState; uniform float uN,uS,uSplit,uTime; uniform vec3 uWin;
    varying vec2 vA,vC,vH; varying float vT,vFlip,vFace; varying vec4 vSt; varying float vI; varying vec3 vR; varying vec2 vL;
    vec3 rot(vec3 v, vec3 a, float t){ float c=cos(t),s=sin(t); return v*c+cross(a,v)*s+a*dot(a,v)*(1.-c); }
    void main(){
      vec4 st=texture2D(tState,vec2((aI+.5)/uN,.5)); float dl=aR.w*.30+aR.x*.10; float t=clamp((uS-dl*step(.0001,uS))/(1.-.40),0.,1.); t*=step(.0001,uS);
      vec2 uvA=mix(aA,cA,uSplit*.035*smoothstep(0.,.2,1.-aR.w*.5));
      float zc=1./(texture2D(tMaps,cA*.5).r*${FACE_A}+${FACE_B}), zv=1./(texture2D(tMaps,uvA*.5).r*${FACE_A}+${FACE_B});
      vec3 c0=unproj(cA,zc,${PT},${PA}), p0=unproj(uvA,zv,${PT},${PA})-c0;
      vec3 c1=uWin+vec3(cB.xy,0.), p1=vec3(aB-cB.xy,0.)*(1.+.28*st.y);
      float go=pow(t,2.4); go=go*go*(3.-2.*go);
      vec3 dir=normalize(vec3((cA.x-.46)*1.5,(.36-cA.y)*1.2,-.25)+(aR.xyz-.5)*vec3(1.,1.,1.5));
      float b=(1.-exp(-t*9.))*(1.-smoothstep(.45,.98,t)); float far=mix(.30,1.5,aR.y*aR.y)+3.2*smoothstep(.1,.6,t);
      vec3 ctr=mix(c0,c1,go)+dir*b*far; ctr+=vec3(sin(uTime*.5+aR.x*40.),cos(uTime*.4+aR.y*40.),0.)*.02*b;
      vec3 loc=mix(p0,p1,smoothstep(.20,.75,t)); vec3 ax=normalize(vec3(aR.x-.5,aR.y-.5,(aR.z-.5)*.7)+.001);
      float turns=(1.+floor(aR.z*3.))*6.28318; float an=turns*(1.-pow(1.-t,1.7))+ (aR.x-.5)*.5*b; loc=rot(loc,ax,an); vec3 n=rot(vec3(0,0,1),ax,an);
      ctr.z+=st.y*.16; vec3 w=ctr+loc; vFace=n.z; vFlip=smoothstep(.10,.13,t+aR.z*.06); vT=t; vA=uvA; vH=aH; vSt=st; vI=aI; vR=aR.xyz; vL=aB; vC=(aB-cB.xy)/(2.06*cB.z);
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `${GLSL} ${FACE_GLSL}
    uniform sampler2D tAtlas; uniform vec2 uGrid; uniform float uCols; uniform vec3 uCur; uniform float uS,uSplit,uGlow,uTop; varying vec2 vA,vC,vH; varying float vT,vFlip,vFace; varying vec4 vSt; varying float vI; varying vec3 vR; varying vec2 vL;
    vec3 cover(vec2 p){ vec2 q=clamp(vec2(.5+p.x,.5-p.y),.012,.988); vec2 cell=vec2(mod(vI,uCols),floor(vI/uCols)); return texture2D(tAtlas,(cell+q)/uGrid).rgb; }
    void main(){
      vec3 c;
      float crack=smoothstep(.0028,.0004,vH.x)*uSplit;
      if(vFlip<.5){ c=shadeFace(vA,1.); c*=uS>0.?(.5+.9*abs(vFace)):1.; float on=uSplit; c+=vec3(1.,.28,.04)*(crack*4.2+smoothstep(.016,0.,vH.x)*.28*on)*(.7+.3*sin(uTime*3.+vR.x*20.)); }
      else { vec2 warp=(vec2(noise(vL*23.),noise(vL*23.+9.))-.5)*.035; vec3 k=cover(vC*.94+warp*.5);
        float wav=.80+.42*fbm(vL*7.+vR.xy*9.); float lum=dot(k,vec3(.3,.6,.1)); vec3 sat=max(mix(vec3(lum),k,1.35),0.);
        float prox=exp(-dot(vL-uCur.xy,vL-uCur.xy)*3.2)*uCur.z;
        vec3 fly=k*(.18+1.05*pow(abs(vFace),3.))+vec3(1.,.86,.6)*pow(abs(vFace),60.)*.5;
        vec3 pane=(sat*(.62+.75*prox+1.5*vSt.x)+sat*sat*(.9+1.6*vSt.x))*wav*uGlow; pane*=mix(1.,.10,vSt.z); pane+=vec3(.9,.95,1.)*uTop*smoothstep(3.6,7.7,vL.y)*.9;
        float land=smoothstep(.90,1.,vT); c=mix(fly,pane,land); float lead=smoothstep(.0135,.0105,vH.y); float bead=smoothstep(.0135,.006,vH.y)*(.5+.5*noise(vL*60.));
        vec3 metal=vec3(.018,.016,.014)+vec3(.50,.36,.17)*bead*(.06+.8*prox+vSt.x*.5); c=mix(c,metal,lead*land);
        c+=vec3(1.,.40,.10)*exp(-vH.y*60.)*(1.-smoothstep(.1,.6,vT))*1.6; }
      gl_FragColor=vec4(c,1.); }` }));
  shards.frustumCulled = false; shards.visible = false; shards.renderOrder = 3; scene.add(shards);

  // ---------- the cathedral (loaded while the visitor reads the first screen)
  const nave = new THREE.Group(); nave.visible = false; scene.add(nave);
  const NU = { tBg: { value: null }, tD: { value: null }, uLit: { value: 0 }, uCut: { value: 0 }, uDim: { value: 1 }, uTime: F.uTime, uPulse: F.uPulse };
  const api = { scene, camera, overlay, cells: wc, state, ready: false, hover: -1, F, SU, lightTarget: new THREE.Vector2(.42, .33) };

  api.loadHi = () => tex(I + 'face-hi.webp', { renderer: r }).then((t) => { if (!t.image) return; F.tHi.value = t; F.uHiOn.value = 1; });

  api.loadNave = async () => {
    const [tBg, tD, tFig, tAtlas] = await Promise.all([tex(I + `nave-bg${m}.webp`, { renderer: r }), tex(I + 'nave-depth.webp', { srgb: false, mip: false, renderer: r }), tex(I + `nave-fig${m}.webp`, { renderer: r }), tex(`assets/covers/atlas${m ? '-sm' : ''}.webp?n=${SONGS.length}`, { renderer: r })]);
    NU.tBg.value = tBg; NU.tD.value = tD; SU.tAtlas.value = tAtlas;
    const bg = new THREE.Mesh(photoGrid(stage.coarse ? 200 : 320, stage.coarse ? 150 : 240), new THREE.ShaderMaterial({ uniforms: NU, transparent: true, vertexShader: `${GLSL} uniform sampler2D tD; varying vec2 vUv; varying float vZ; varying vec3 vW; void main(){ vUv=uv; float s=texture2D(tD,uv).r; float z=1./(s*s*${NAVE_A}+${NAVE_B}); vec3 p=unproj(uv,z,${PT},${PA}); vZ=z; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `${GLSL} uniform sampler2D tBg,tD; uniform float uLit,uCut,uDim,uTime,uPulse; varying vec2 vUv; varying float vZ; varying vec3 vW; 
      bool win(vec2 p){ float x=abs(p.x-.085),y=p.y-1.16,y0=6.055; return y>-.12&&(y<y0?x<1.13:length(vec2(x+1.13,y-y0))<2.26); }
      float zz(vec2 u){ float s=texture2D(tD,u).r; return 1./(s*s*${NAVE_A}+${NAVE_B}); }
      void main(){ vec3 c=texture2D(tBg,vUv).rgb; vec2 e=vec2(.004,.005); float g=(abs(zz(vUv+vec2(e.x,0.))-zz(vUv-vec2(e.x,0.)))+abs(zz(vUv+vec2(0.,e.y))-zz(vUv-vec2(0.,e.y))))/vZ; float hole=smoothstep(.22,.5,g)*uCut; if(uDim<.01||hole>.5||(uCut>.5&&vW.z<-25.3&&win(vW.xy))) discard;
        float w=smoothstep(.30,.0,vUv.y)*.5+.5; vec2 q=(vUv-vec2(.5,.2))*vec2(1.339,1.); float from=exp(-dot(q,q)*3.5); float beam=smoothstep(.15,.5,dot(c,vec3(.33))); float dust=.75+.5*fbm(vUv*vec2(5.,8.)+vec2(uTime*.05,-uTime*.03));
        float lit=mix(.07,1.,uLit)*mix(.55,1.25,from)*w; vec3 k=c*lit*(1.+.5*beam*dust)+c*c*uLit*.7*dust*beam; k=mix(k,k*vec3(.88,.97,1.12),.35); k*=1.+uPulse*.12; 
        vec2 ed=smoothstep(vec2(0.),vec2(.05,.03),vUv)*smoothstep(vec2(0.),vec2(.05,.04),1.-vUv); k*=mix(1.,ed.x*ed.y,uCut);
        gl_FragColor=vec4(k*(1.-hole),uDim); }` }));
    bg.frustumCulled = false; bg.renderOrder = 1; nave.add(bg); api.bg = bg;
    const fz = 4.35, fig = new THREE.Mesh(photoGrid(1, 1, [.425, .239955, .5875, .931920]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...NU, t: { value: tFig } }, vertexShader: `${GLSL} varying vec2 vUv; void main(){ vUv=(uv-vec2(.425,.239955))/vec2(.1625,.691964); gl_Position=projectionMatrix*viewMatrix*vec4(unproj(uv,${fz},${PT},${PA}),1.); }`,
      fragmentShader: `uniform sampler2D t; uniform float uLit,uDim,uPulse; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); if(c.a<.01) discard; gl_FragColor=vec4(c.rgb*mix(.10,1.15,uLit)*(1.+uPulse*.15)*uDim,c.a); }` }));
    fig.frustumCulled = false; fig.renderOrder = 4; nave.add(fig); api.fig = fig;
    // stone wall around the window, seen from close
    const avg = []; for (let k = 0; k < 8; k++) { const c = new THREE.Color(0, 0, 0); let n = 0; SONGS.forEach((s, i) => { if (Math.abs(wc[i].c[1] / WIN.h * 7 - k) < .7) { c.add(new THREE.Color(s.c || '#8a7a5a')); n++; } }); avg.push(c.multiplyScalar(1 / Math.max(1, n))); }
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uCol: { value: avg }, uWin: SU.uWin, uGlow: SU.uGlow, uCur: SU.uCur, uTop: SU.uTop }, vertexShader: `uniform vec3 uWin; varying vec2 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xy-uWin.xy; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${GLSL} uniform float uA,uGlow,uTop; uniform vec3 uCol[8],uCur; varying vec2 vP;
      float sd(vec2 p){ float w=${WIN.w.toFixed(3)},h=${WIN.h.toFixed(3)},y0=h-w*.866025; float x=abs(p.x); float body=max(x-w*.5,-p.y); float arch=length(vec2(x+w*.5,p.y-y0))-w; return p.y>y0?arch:body; }
      void main(){ float d=sd(vP); if(d<-.004) discard; float y=clamp(vP.y/${WIN.h.toFixed(2)}*7.,0.,6.999); int i=int(y); vec3 col=mix(uCol[0],uCol[1],clamp(y,0.,1.)); for(int k=1;k<7;k++) col=mix(col,uCol[k+1],clamp(y-float(k),0.,1.)); col=mix(col,vec3(.6,.62,.66),.35);
        vec2 b=vP*vec2(1.15,2.3); b.x+=.5*mod(floor(b.y),2.); vec2 f=abs(fract(b)-.5); float joint=smoothstep(.49,.455,f.x)*smoothstep(.5,.45,f.y); float st=fbm(vP*9.)*.7+fbm(vP*31.)*.5; float tone=(.40+.6*st)*mix(.35,1.,joint)*(.8+.35*hash(floor(b)));
        float mold=smoothstep(.0,.015,d)*smoothstep(.20,.185,d); float bev=.5+.5*sin(d*95.); float li=exp(-d*1.5)*.50+exp(-d*7.)*.8; vec3 c=col*tone*li*uGlow; c=mix(c,col*(.10+.65*bev*st)*exp(-d*4.)*1.5*uGlow,mold); float px=exp(-dot(vP-uCur.xy,vP-uCur.xy)*1.6)*uCur.z; c+=vec3(.9,.72,.45)*tone*px*.16+vec3(.8,.9,1.)*tone*uTop*li*1.2;
        gl_FragColor=vec4(c,uA); }` }));
    wall.position.set(WIN_POS.x, WIN_POS.y + 4, WIN_POS.z - .02); wall.renderOrder = .5; nave.add(wall); api.wall = wall;
    // dust in the air
    const dn = stage.coarse ? 500 : 1300, dp = new Float32Array(dn * 3); for (let i = 0; i < dn; i++) dp.set([(rnd(i, 5) - .5) * 7, rnd(i, 6) * 7 - 1, -rnd(i, 7) * 26 - .5], i * 3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: F.uTime, uLit: NU.uLit, uPx: { value: 1 } }, vertexShader: `uniform float uTime,uPx; varying float vA; void main(){ vec3 p=position; p.x+=sin(uTime*.12+p.z*3.)*.4; p.y+=sin(uTime*.09+p.x*4.)*.35; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z; gl_PointSize=min(14.,uPx*.010/max(d,.1)); vA=smoothstep(.2,1.2,d)*smoothstep(26.,6.,d); }`,
      fragmentShader: `uniform float uLit; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.88,.68)*smoothstep(.5,.05,d)*vA*.30*uLit,1.); }` }));
    dust.frustumCulled = false; dust.renderOrder = 5; nave.add(dust); api.dust = dust; api.ready = true;
  };

  // ---------- camera and light along the scroll (S = screens scrolled)
  const eye = (u, v, z, k) => { const p = unproject(u, v, z); return [p.x, p.y, -z * (1 - 1 / k)]; };
  let L0 = new THREE.Vector3(.5, .3, .3), sway = new THREE.Vector2(), look = new THREE.Vector2();
  api.update = ({ S, t, dt, pointer, active, level, T }) => {
    const asp = stage.w / stage.h, tall = asp < .8; F.uTime.value = t; F.uPulse.value = level;
    const C = api.track && api.trackTall === tall ? api.track : (api.trackTall = tall, api.track = track(tall
      ? [[0, eye(.478, .44, 1.06, 1.06)], [.7, eye(.478, .42, 1.06, 1.12)], [3.5, eye(.45, .362, 1.06, 2.5)], [4.15, eye(.45, .362, 1.06, 2.7)], [5.9, [0, 0, -.1], 'out'], [6.6, [0, .05, -.6]], [7.6, [-.62, .1, -3.5]], [9.1, [.085, 2.0, -24.1]], [T.W1 - .9, [.085, 7.5, -24.1], 'lin'], [T.W1, [.085, 7.75, -26.4], 'in']]
      : [[0, eye(.5, .425, 1.06, 1.04)], [.7, eye(.49, .42, 1.06, 1.10)], [3.5, eye(.452, .366, 1.06, 2.9)], [4.15, eye(.452, .366, 1.06, 3.1)], [5.9, [0, .12, -.05], 'out'], [6.6, [0, .14, -.5]], [7.6, [-.85, .12, -3.5]], [9.1, [.085, 1.95, -24.0]], [T.W1 - .9, [.085, 7.75, -24.0], 'lin'], [T.W1, [.085, 7.85, -26.45], 'in']]));
    const p = C(S), inWin = smooth(8.6, 9.3, S), inFace = 1 - smooth(3.9, 4.6, S);
    sway.x = damp(sway.x, pointer.x, 3, dt); sway.y = damp(sway.y, pointer.y, 3, dt);
    const amp = lerp(lerp(.22, .030, inFace), .16, inWin), sn = tall ? Math.sin((S - 9.1) * 1.9) * .46 * inWin * (1 - smooth(T.W1 - 1.2, T.W1 - .6, S)) : 0;
    camera.position.set(p[0] + sway.x * amp + sn, p[1] - sway.y * amp * .6, p[2]);
    if (api.focus >= 0) {
      api.focusK = damp(api.focusK, api.pinned === api.focus ? 1 - smooth(.12, .9, Math.abs(S - api.focusS)) : 0, 4, dt);
      camera.position.x = lerp(camera.position.x, WIN_POS.x + wc[api.focus].c[0], api.focusK); camera.position.y = lerp(camera.position.y, WIN_POS.y + wc[api.focus].c[1], api.focusK);
    }
    const pitch = tall ? 0 : track([[4.3, 0], [5.9, .028], [7, .04], [7.9, .10], [8.8, 0]])(S);
    camera.rotation.set(pitch + sway.y * .012 * (1 - inFace), -sway.x * lerp(.03, .045, inFace) + track([[6.6, 0], [7.5, -.10], [8.4, 0]])(S), 0);
    camera.fov = stage.fov(asp, PHOTO.aspect, PHOTO.T, 1.02); camera.aspect = asp; camera.updateProjectionMatrix();

    // the visitor's light on the face
    const ht = camera.position, half = Math.tan((camera.fov * Math.PI) / 360), zf = 1.06 + ht.z, wx = ht.x + pointer.x * half * asp * zf, wy = ht.y - pointer.y * half * zf;
    const pu = .5 + wx / (2 * PHOTO.T * PHOTO.aspect * 1.06), pv = .5 - wy / (2 * PHOTO.T * 1.06), drift = 1 - active;
    const du = .5 + Math.sin(t * .42) * .17, dv = .30 + Math.sin(t * .31 + 1) * .13;
    L0.x = damp(L0.x, lerp(pu, du, drift), 5, dt); L0.y = damp(L0.y, lerp(pv, dv, drift), 5, dt); L0.z = damp(L0.z, lerp(.28, .20, smooth(1, 3.4, S)), 5, dt);
    F.uLight.value.copy(L0);
    const intro = api.intro ?? 1; // 0 → 1 after loading
    F.uKey.value = intro * track([[0, 1.0], [2.6, .95], [3.55, .34], [4.0, .10], [4.15, .9], [4.6, 1.2]])(S); F.uAmb.value = intro * track([[0, .20], [2.6, .13], [4.0, .03], [4.3, .16]])(S);
    F.uCrackOn.value = track([[.3, 0], [3.5, .85], [4.0, 1.15]])(S); F.uEyes.value = track([[2.2, 0], [3.3, 1], [4.1, 1.7]])(S);
    SU.uSplit.value = track([[3.25, 0], [4.05, 1]])(S); SU.uS.value = S <= ST.break ? 0 : clamp((S - ST.break) / (ST.land - ST.break));
    const sh = S > 3.25 && api.ready; shards.visible = sh; face.visible = S < ST.break || !api.ready; faceBg.visible = face.visible;
    nave.visible = api.ready && S > ST.break;
    // logo on the first screen
    let iw = tall ? .78 : Math.min(.60, .60 * (1.9 / Math.max(asp, 1.2))), cy = tall ? -.14 : -.50; const la = 2048 / 974; overlay.camera.left = -asp; overlay.camera.right = asp; overlay.camera.updateProjectionMatrix();
    if (!tall && api.textTop) { // wide screens: the gold stays clear of the words at the bottom (the art is 77% of its picture)
      const low = 1 - 2 * (api.textTop - 12 / stage.h), art = asp * iw * .77 / la; // overlay units: -1 is the bottom edge
      if (cy - art < low) { cy = Math.min(-.24, low + art); if (cy - art < low) iw = Math.max(.34, (cy - low) * la / (asp * .77)); }
    }
    logo.visible = S < 1.25; logo.scale.set(2 * asp * iw, (2 * asp * iw) / la, 1); logo.position.y = cy + S * .28; logoU.uOut.value = smooth(.12, 1.05, S); logoU.uIn.value = clamp((intro - .35) / .65);
    logoU.uL.value.set(lerp(Math.sin(t * .42) * asp * .7, pointer.x * asp, active), lerp(-.3 + Math.sin(t * .6) * .5, -pointer.y, active), .42);
    if (api.ready) {
      NU.uLit.value = track([[4.15, .02], [4.8, .22], [6.3, .75], [6.9, 1]])(S); NU.uCut.value = smooth(6.6, 7.2, S); NU.uDim.value = 1 - smooth(7.9, 8.55, S); api.bg.material.depthWrite = NU.uDim.value > .6;
      api.fig.visible = S < 8.2; api.wall.visible = S > 7.5; api.wall.material.uniforms.uA.value = smooth(7.55, 8.0, S); api.dust.material.uniforms.uPx.value = stage.h * stage.dpr * 1.6;
      SU.uTop.value = smooth(T.W1 - 1.5, T.W1 - .1, S); SU.uGlow.value = lerp(1.25, 1, inWin) * (1 + level * .25);
      // light of the cursor on the glass
      const hw = half * (ht.z - WIN_POS.z); SU.uCur.value.set(ht.x + pointer.x * hw * asp - WIN_POS.x, ht.y - pointer.y * hw - WIN_POS.y, inWin * lerp(.45, 1, active));
      for (let i = 0; i < N; i++) { const on = i === api.hover || i === api.pinned ? 1 : 0, dim = api.filter && !api.filter(i) ? 1 : 0; state[i * 4] = damp(state[i * 4], on + (api.playing === i ? level * .6 : 0), 9, dt); state[i * 4 + 1] = damp(state[i * 4 + 1], on, 9, dt); state[i * 4 + 2] = damp(state[i * 4 + 2], dim, 6, dt); }
      tState.needsUpdate = true;
    }
  };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  api.pick = (px, py) => { // pointer (-1..1, y down) → song index or -1
    v2.set(px, -py); camera.updateMatrixWorld(); ray.setFromCamera(v2, camera); const o = ray.ray.origin, d = ray.ray.direction; if (d.z >= 0) return -1; const k = (WIN_POS.z - o.z) / d.z, x = o.x + d.x * k - WIN_POS.x, y = o.y + d.y * k - WIN_POS.y;
    if (y < 0 || y > WIN.h || Math.abs(x) > WIN.w / 2) return -1; let b = -1, bd = 1e9; wc.forEach((c, i) => { const q = (c.s[0] - x) ** 2 + (c.s[1] - y) ** 2; if (q < bd) { bd = q; b = i; } }); return b;
  };
  const tmp = new THREE.Vector3();
  api.screenOf = (i) => { tmp.set(WIN_POS.x + wc[i].c[0], WIN_POS.y + wc[i].c[1], WIN_POS.z).project(camera); return [(tmp.x + 1) / 2 * stage.w, (1 - tmp.y) / 2 * stage.h]; };
  api.sun = () => { tmp.set(WIN_POS.x, WIN_POS.y + 5, WIN_POS.z).project(camera); return [(tmp.x + 1) / 2, (tmp.y + 1) / 2]; };
  // a link to one song: scroll near its height; the camera then glides to the pane while its card stays open
  api.focusOn = (i) => {
    const y = WIN_POS.y + wc[i].c[1]; let best = 11, gap = 1e9;
    if (api.track) for (let s = 9.8; s <= 12.2; s += .02) { const d = Math.abs(api.track(s)[1] - y); if (d < gap) { gap = d; best = s; } } // above 12.2 the light washes the panes out
    api.focus = i; api.focusK = 0; return (api.focusS = best);
  };
  api.songAt = () => { let b = 0, bd = 1e9; wc.forEach((c, i) => { const q = Math.abs(c.c[1] - (camera.position.y - WIN_POS.y)); if (q < bd) { bd = q; b = i; } }); return b; };
  return api;
}
