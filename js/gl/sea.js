// World 2: a night sea where every wave is the loudness of one song, oldest first.
import { THREE, GLSL, PHOTO, tex, track, smooth, clamp, damp, lerp } from './util.js';

const GAP = 1.1, X = 30;
export function wordTexture(lines, font = 'Pirata One', color = '#f6f4f0', size = 300) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `${size}px "${font}"`;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)), lh = size * .92; c.width = Math.ceil(w + size * .3); c.height = Math.ceil(lh * lines.length + size * .35);
  g.font = `${size}px "${font}"`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; lines.forEach((l, i) => g.fillText(l, c.width / 2, size * .88 + i * lh));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.aspect = c.width / c.height; return t;
}

export async function createSea(stage, SONGS, VIDEOS, skyTex) {
  const N = SONGS.length, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 160);
  const env = await (async () => { const im = new Image(); im.src = 'assets/data/env.png?n=' + SONGS.length; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const px = g.getImageData(0, 0, im.width, im.height).data, o = new Uint8Array(px.length / 4); for (let i = 0; i < o.length; i++) o[i] = px[i * 4]; return o; })(); // one row of 256 loudness values per song
  const data = new Uint8Array(N * 256); data.set(env.subarray(0, N * 256));
  const tEnv = new THREE.DataTexture(data, 256, N, THREE.RedFormat, THREE.UnsignedByteType); tEnv.minFilter = tEnv.magFilter = THREE.LinearFilter; tEnv.unpackAlignment = 1; tEnv.needsUpdate = true;
  const M = VIDEOS.length, mp = VIDEOS.map((_, k) => new THREE.Vector4()), mc = VIDEOS.map((v) => new THREE.Color(v.accent || '#b89b6a'));
  const U = { tEnv: { value: tEnv }, uN: { value: N }, uTime: { value: 0 }, uFlat: { value: 0 }, uCam: { value: new THREE.Vector3() }, uCur: { value: 0 }, uLevel: { value: 0 }, uMP: { value: mp }, uMC: { value: mc }, uIn: { value: 0 }, uPx: { value: 1 }, uPtr: { value: 0 } };

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: skyTex }, uHor: { value: .5 }, uAsp: { value: 1 }, uTime: U.uTime, uBolt: { value: 0 }, uK: { value: 1 }, uX: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `${GLSL} uniform sampler2D t; uniform float uHor,uAsp,uTime,uBolt,uK,uX; varying vec2 vUv; void main(){ float y=(vUv.y-uHor); vec2 u=vec2(.5+(vUv.x-.5)*.80*min(1.,uAsp)+sin(uTime*.02)*.06,.525-max(y,0.)*.72); u+=(vec2(noise(vUv*4.+uTime*.05),noise(vUv*4.+7.-uTime*.04))-.5)*.02; vec3 c=texture2D(t,u).rgb; c=pow(c,vec3(1.5))*vec3(.62,.80,1.05); float b=exp(-pow((vUv.x-uX)*3.,2.)-y*2.5); c=c*(.20+uBolt*2.6*b)*step(0.,y); c+=vec3(.06,.075,.095)*exp(-abs(y)*16.); gl_FragColor=vec4(c*uK,1.); }` }));
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  const seg = stage.coarse ? 300 : 620, pos = new Float32Array((seg + 1) * 2 * 3), idx = [];
  for (let i = 0; i <= seg; i++) { const q = (i / seg) * 2 - 1, x = Math.sign(q) * Math.pow(Math.abs(q), 1.55); pos.set([x * X, 1, 0, x * X, 0, 0], i * 6); if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = N;
  const id = new Float32Array(N), col = new Float32Array(N * 3); SONGS.forEach((s, i) => { id[i] = i; const c = new THREE.Color(s.c || '#b89b6a'), h = {}; c.getHSL(h); c.setHSL(h.h, Math.min(1, h.s * 1.2), clamp(h.l, .5, .7)); col.set([c.r, c.g, c.b], i * 3); });
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(id, 1)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(col, 3));
  const ridges = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: `${GLSL} attribute float aI; attribute vec3 aC; uniform sampler2D tEnv; uniform float uN,uTime,uFlat,uLevel,uIn,uCur; uniform vec3 uCam; varying vec3 vC,vW; varying float vTop,vI,vE;
    void main(){ float x=position.x, i=aI; float z=-i*${GAP}; float e=texture2D(tEnv,vec2(x/${(X * 2).toFixed(1)}+.5,(i+.5)/uN)).r; float ax=abs(x);
      float amp=mix(.16,2.35,smoothstep(1.2,11.,ax))*(1.-smoothstep(22.,30.,ax)*.8); float h=pow(e,1.7)*amp; h+=(noise(vec2(x*5.5,i*3.7+uTime*.9))-.5)*(.10+.34*e)*(.35+amp*.4); h*=1.+uLevel*.55;
      float sw=.16*sin(x*.34+i*.42+uTime*.75)+.09*sin(x*.9-i*.7-uTime*1.1); float near=smoothstep(60.,20.,uCam.z-z); h=h*(1.-uFlat)*mix(.55,1.,near)*uIn+sw*mix(uIn,.55,uFlat); 
      vTop=h; float y=position.y>.5?h:-3.; vC=aC; vI=i; vE=e; vec4 w=vec4(x,y,z+.12*sin(x*.5+i),1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL} uniform float uTime,uCur,uFlat,uLevel,uPx,uIn; uniform vec3 uCam; uniform vec4 uMP[${M}]; uniform vec3 uMC[${M}]; varying vec3 vC,vW; varying float vTop,vI,vE;
    void main(){ float f=vTop-vW.y, a=max(fwidth(f),1e-5); float dist=uCam.z-vW.z; float fog=exp(-dist*.026); float wpx=mix(2.1,1.0,smoothstep(2.,26.,dist))*uPx; float line=1.-smoothstep(wpx-.6,wpx+.8,f/a);
      vec3 c=vec3(.006,.008,.011); float cur=1.-smoothstep(0.,1.1,abs(vI-uCur)); vec3 l=mix(vec3(.80,.77,.70),vC,.52)*(.20+.80*vE*vE)*.85; float ph=fract(uTime*.03+hash(vec2(vI,3.))); float px=vW.x/${(X * 2).toFixed(1)}+.5; float run=exp(-pow((px-ph)*38.,2.)); l+=vec3(1.,.66,.26)*run*1.9; l=mix(l,vec3(1.,.74,.36)*1.7,cur*.75*(1.-uFlat));
      float depth=f; c+=l*.055*exp(-depth*2.6)*(1.+uLevel); vec3 lum=vec3(0.); for(int k=0;k<${M};k++){ vec3 d=vW-uMP[k].xyz; d.z*=.55; lum+=uMC[k]*uMP[k].w*exp(-dot(d,d)*.055); } c+=lum*(.10*exp(-depth*1.6)+.02); l+=lum*1.1;
      c=mix(c,l*(1.+uLevel*.6),line); vec3 fc=vec3(.018,.024,.032); gl_FragColor=vec4(mix(fc,c,fog)*mix(1.,.45,uFlat),1.); }` }));
  ridges.frustumCulled = false; scene.add(ridges);

  // ---------- screens that rise from the water
  const slabs = VIDEOS.map((v, k) => {
    const im = document.createElement('video'); Object.assign(im, { muted: true, loop: true, playsInline: true, preload: 'none', crossOrigin: 'anonymous' }); im.src = stage.coarse ? v.srcSmall : v.src;
    const u = { t: { value: null }, tP: { value: null }, uV: { value: 0 }, uOn: { value: 0 }, uFog: { value: 0 }, uTime: U.uTime, uLevel: U.uLevel };
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.343, .14), [0, 1, 2, 3, 4, 5].map((f) => f === 4 ? new THREE.ShaderMaterial({ uniforms: u, vertexShader: `varying vec2 vUv; varying float vY; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${GLSL} uniform sampler2D t,tP; uniform float uV,uOn,uFog,uTime,uLevel; varying vec2 vUv; varying float vY; void main(){ vec2 q=vec2(vUv.x,1.-vUv.y); vec3 c=mix(texture2D(tP,q).rgb,texture2D(t,q).rgb,uV); vec2 e=min(vUv,1.-vUv)*vec2(5.6,2.343); float b=smoothstep(.0,.05,min(e.x,e.y)); c*=b*uOn*(1.28+uLevel*.4); c*=.86+.14*smoothstep(0.,.6,vY); gl_FragColor=vec4(mix(vec3(.018,.024,.032),c,uFog),1.); }` }) : new THREE.MeshBasicMaterial({ color: 0x050607 })));
    const r = Math.round(N * (.07 + .86 * (k + .5) / M)), side = k % 2 ? 1 : -1; mesh.position.set(side * 4.3, -2, -r * GAP); mesh.rotation.y = -side * .42; scene.add(mesh);
    return { v, k, mesh, u, video: im, r, side, vt: null };
  });

  // ---------- the years
  const first = {}; SONGS.forEach((s, i) => { const y = (s.d || '').slice(0, 4); if (y && !(y in first)) first[y] = i; });
  const years = Object.entries(first).map(([y, i]) => { const t = wordTexture([y]); const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * t.aspect, 4.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: t }, uA: { value: 0 } }, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `uniform sampler2D t; uniform float uA; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); gl_FragColor=vec4(vec3(.72,.56,.32)*(.6+.8*vUv.y),c.a*uA); }` })); m.position.set(0, 2.5, -(i + 13) * GAP); scene.add(m); return m; });

  const api = { scene, camera, slabs, hor: .5, cur: 0, active: null }, sw = new THREE.Vector2(); let bolt = 0, next = 4;
  const load = (s) => { if (s.asked) return; s.asked = true; tex(s.v.poster).then((p) => { s.u.tP.value = p; s.u.t.value = p; s.mesh.visible = true; s.ok = true; }); };
  api.update = ({ S, t, dt, pointer, level, T, live, horEnd }) => {
    const asp = stage.w / stage.h, tall = asp < .8; U.uTime.value = t; U.uLevel.value = damp(U.uLevel.value, level, 12, dt); U.uPx.value = stage.dpr;
    const p = clamp((S - T.S0) / (T.S1 - T.S0)), go = track([[0, 0], [.06, .012], [.9, .93, 'lin'], [1, 1]])(p); const z = lerp(5, -(N - 4) * GAP, go); U.uIn.value = smooth(T.W1 + .2, T.W1 + 1.0, S); U.uFlat.value = smooth(T.S1 - 1.0, T.S1 + .1, S);
    sw.x = damp(sw.x, pointer.x, 2.5, dt); sw.y = damp(sw.y, pointer.y, 2.5, dt);
    const roll = Math.sin(go * 26) * .035 * (1 - U.uFlat.value); camera.position.set(sw.x * .9 + Math.sin(go * 26) * .7 * (1 - U.uFlat.value), track([[0, 1.25], [.12, 1.75], [.9, 1.75], [1, 1.25]])(p) - sw.y * .3, z); U.uCam.value.copy(camera.position);
    camera.aspect = asp; camera.fov = tall ? 52 : lerp(40, stage.fov(asp, PHOTO.aspect, PHOTO.T, 1.0), smooth(.9, 1, p)); const half = Math.tan((camera.fov * Math.PI) / 360);
    api.hor = lerp(.56, horEnd, smooth(.88, 1, p)); camera.rotation.set(Math.atan((.5 - api.hor) * 2 * half), -sw.x * .05, roll, 'YXZ'); camera.updateProjectionMatrix();
    if (live && t > next) { bolt = 1; next = t + 5 + Math.random() * 9; sky.material.uniforms.uX.value = .15 + Math.random() * .7; } bolt *= Math.exp(-dt * 5.5); const bb = bolt * (.6 + .4 * Math.sin(t * 60));
    const su = sky.material.uniforms; su.uHor.value = api.hor; su.uAsp.value = asp; su.uBolt.value = Math.max(0, bb); su.uK.value = lerp(.0, 1, U.uIn.value) * lerp(1, 1.5, U.uFlat.value);
    api.cur = clamp(Math.round((-z + 5.5) / GAP), 0, N - 1); U.uCur.value = damp(U.uCur.value, api.cur, 10, dt); if (Math.abs(U.uCur.value - api.cur) > 8) U.uCur.value = api.cur;
    let best = null;
    for (const s of slabs) { const d = camera.position.z - s.mesh.position.z, on = live && d > -1 && d < 60; if (d < 85 && d > -20) load(s); const rise = smooth(42, 22, d) * (1 - U.uFlat.value); s.mesh.position.y = lerp(-1.6, 1.62, rise); s.mesh.position.x = s.side * (tall ? lerp(1.0, 3.3, smooth(10, 3, d)) : lerp(3.2, 4.5, smooth(14, 4, d))); s.mesh.visible = !!s.ok && d > -2 && d < 62; s.mesh.scale.setScalar(tall ? .82 : 1);
      s.u.uOn.value = smooth(44, 26, d); s.u.uFog.value = Math.exp(-Math.max(0, d) * .016); mp[s.k].set(s.mesh.position.x, .4, s.mesh.position.z + .8, s.u.uOn.value * rise * 1.1);
      if (on && s.ok && d < (stage.coarse ? 24 : 40)) { if (!s.vt) { s.vt = new THREE.VideoTexture(s.video); s.vt.flipY = false; s.vt.colorSpace = THREE.SRGBColorSpace; s.vt.generateMipmaps = false; s.vt.minFilter = THREE.LinearFilter; s.u.t.value = s.vt; } if (s.video.paused) s.video.play().catch(() => {}); s.u.uV.value = damp(s.u.uV.value, s.video.readyState > 2 ? 1 : 0, 6, dt); } else if (!s.video.paused) s.video.pause();
      if (d > 3.2 && d < 30 && (!best || d < best.d)) best = { s, d }; }
    api.active = best && U.uFlat.value < .2 ? best.s : null;
    for (const y of years) { const d = camera.position.z - y.position.z; y.visible = d > 0 && d < 60; y.material.uniforms.uA.value = smooth(56, 34, d) * smooth(3, 12, d) * .9 * U.uIn.value * (1 - U.uFlat.value); y.scale.setScalar(tall ? .55 : 1); y.position.y = tall ? 3.6 : 2.9; }
  };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  api.pick = (x, y) => { v2.set(x, -y); ray.setFromCamera(v2, camera); const h = ray.intersectObjects(slabs.filter((s) => s.mesh.visible).map((s) => s.mesh))[0]; return h ? slabs.find((s) => s.mesh === h.object) : null; };
  api.pause = () => slabs.forEach((s) => s.video.pause());
  return api;
}
