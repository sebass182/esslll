// World 3: the cliff. The title stands behind the figure, then the figure leaves as ash.
import { THREE, GLSL, PHOTO, tex, track, smooth, clamp, damp, lerp, unproject, photoGrid } from './util.js';
import { wordTexture } from './sea.js';

const A = .47, B = .004, BOX = [.425, .200893, .729167, .892857], FZ = 3.83;
export async function createCliff(stage, tBg, title) {
  const m = stage.coarse ? '-m' : '', scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 700), PT = PHOTO.T.toFixed(5), PA = PHOTO.aspect.toFixed(5);
  const [tD, tFig] = await Promise.all([tex('assets/img/cliff-depth.webp', { srgb: false, mip: false }), tex(`assets/img/cliff-fig${m}.webp`, { renderer: stage.renderer })]);
  const U = { tBg: { value: tBg }, tD: { value: tD }, uTime: { value: 0 }, uBolt: { value: 0 }, uLit: { value: 0 }, uCalm: { value: 0 }, uPulse: { value: 0 } };
  const bg = new THREE.Mesh(photoGrid(stage.coarse ? 160 : 260, stage.coarse ? 120 : 194), new THREE.ShaderMaterial({ uniforms: U, vertexShader: `${GLSL} uniform sampler2D tD; varying vec2 vUv; void main(){ vUv=uv; float s=texture2D(tD,uv).r; vec2 q=(uv-.5)*1.06+.5; gl_Position=projectionMatrix*viewMatrix*vec4(unproj(q,1./(s*s*${A}+${B}),${PT},${PA}),1.); }`,
    fragmentShader: `${GLSL} uniform sampler2D tBg,tD; uniform float uTime,uBolt,uLit,uCalm,uPulse; varying vec2 vUv;
    void main(){ float s=texture2D(tD,vUv).r; float far=1.-smoothstep(.10,.20,s); float hor=.536; float sky=smoothstep(hor+.004,hor-.02,vUv.y)*far, sea=smoothstep(hor+.01,hor+.05,vUv.y)*far;
      vec2 u=vUv; float depth=clamp((vUv.y-hor)/.46,0.,1.); vec3 c;
      { // two phases of a slow flow, so it never stretches
        vec2 fl=sky*vec2(.030,.003)*(1.+noise(vUv*5.))+sea*vec2((noise(vUv*vec2(9.,26.)+uTime*.18)-.5)*.030*depth+.006*depth,(noise(vUv*vec2(16.,60.)-vec2(0.,uTime*.5))-.5)*.014*depth); float rate=mix(.045,.16,sea); float a=fract(uTime*rate),b=fract(uTime*rate+.5); vec3 c1=texture2D(tBg,u-fl*(a-.5)*2.).rgb,c2=texture2D(tBg,u-fl*(b-.5)*2.).rgb; c=mix(c1,c2,abs(a-.5)*2.); }
      float foam=smoothstep(.28,.6,dot(c,vec3(.33)))*sea; c*=1.+foam*.35*sin(uTime*1.3+vUv.x*40.+vUv.y*80.); 
      c=mix(c,c*vec3(.86,.97,1.08),.5); vec3 k=c*uLit*mix(1.,.82,sky); float cl=fbm(vUv*vec2(5.,9.)+3.); k+=c*uBolt*(sky*(.4+2.4*smoothstep(.35,.7,cl))+.55); k*=1.-.35*smoothstep(.55,1.,vUv.y)*(1.-far); gl_FragColor=vec4(k*(1.+uPulse*.10),1.); }` }));
  bg.frustumCulled = false; bg.renderOrder = 0; scene.add(bg);

  const mkTitle = (lines) => { const t = wordTexture(lines, 'Pirata One', '#f6f4f0', 380); const me = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: t }, uA: { value: 0 }, uTime: U.uTime, uBolt: U.uBolt }, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `${GLSL} uniform sampler2D t; uniform float uA,uTime,uBolt; varying vec2 vUv; void main(){ float a=texture2D(t,vUv).a; float n=fbm(vUv*vec2(7.,3.)+vec2(uTime*.03,0.)); float r=smoothstep(n*.9-.02,n*.9+.16,uA*1.15); vec3 c=mix(vec3(.88,.86,.81),vec3(.62,.67,.72),smoothstep(.75,.0,vUv.y)*.5); gl_FragColor=vec4(c*(.92+uBolt),a*r); }` })); me.userData.asp = t.aspect; me.userData.pad = 114 / t.image.width; me.renderOrder = 1; scene.add(me); return me; };
  // a long title is cut into two lines of about the same length
  const halves = (s) => { const w = s.split(' '); if (w.length < 2) return [s]; let best = null; for (let i = 1; i < w.length; i++) { const l = [w.slice(0, i).join(' '), w.slice(i).join(' ')], m = Math.max(l[0].length, l[1].length); if (!best || m < best.m) best = { m, l }; } return best.l; };
  // tall screens: the title above the head. wide screens: half of it on each side of the head (one word: on its left)
  const parts = halves(title), tTall = mkTitle(parts), tWide = parts.map((w) => mkTitle([w]));

  const FU = { ...U, t: { value: tFig }, uAsh: { value: 0 } };
  const relT = `float relT(vec2 q){ return clamp((1.-q.x)*.50+q.y*.16+(fbm(q*vec2(5.,9.))-.35)*.55,0.,1.); }`;
  const flap = `vec2 flap(vec2 q,float t){ float w=smoothstep(.34,.95,q.x)*smoothstep(.62,.44,q.y)*smoothstep(.03,.14,q.y); float a=sin(q.x*9.-t*7.2+q.y*6.)+.5*sin(q.x*17.-t*11.+q.y*13.); return vec2(.010*cos(q.x*8.-t*6.),.026*a)*w; }`;
  const fig = new THREE.Mesh(photoGrid(60, 90, BOX), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: FU, vertexShader: `${GLSL} ${flap} uniform float uTime; varying vec2 vQ; void main(){ vQ=(uv-vec2(${BOX[0]},${BOX[1]}))/vec2(${BOX[2] - BOX[0]},${BOX[3] - BOX[1]}); gl_Position=projectionMatrix*viewMatrix*vec4(unproj((uv-.5)*1.+.5+flap(vQ,uTime),${FZ},${PT},${PA}),1.); }`,
    fragmentShader: `${GLSL} ${relT} uniform sampler2D t; uniform float uAsh,uLit,uBolt; varying vec2 vQ; void main(){ vec4 c=texture2D(t,vQ); if(c.a<.01) discard; float r=relT(vQ); float k=uAsh*1.12; float a=smoothstep(k-.015,k+.03,r); float rim=smoothstep(k+.10,k,r)*step(.001,uAsh); vec3 o=c.rgb*(.95*uLit+uBolt*1.3)+vec3(1.,.36,.08)*rim*.55*a; gl_FragColor=vec4(o,c.a*(uAsh>0.?a:1.)); }` }));
  fig.frustumCulled = false; fig.renderOrder = 3; scene.add(fig);

  // ash: thousands of grains taken from the picture itself
  const img = tFig.image, cw = 300, ch = Math.round((cw * img.height) / img.width), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, cw, ch); const px = cx.getImageData(0, 0, cw, ch).data, ok = []; for (let i = 0; i < cw * ch; i++) if (px[i * 4 + 3] > 120) ok.push(i);
  const n = stage.coarse ? 26000 : 80000, q = new Float32Array(n * 2), c = new Float32Array(n * 3), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const k = ok[(Math.random() * ok.length) | 0]; q.set([((k % cw) + Math.random()) / cw, (((k / cw) | 0) + Math.random()) / ch], i * 2); c.set([px[k * 4] / 255, px[k * 4 + 1] / 255, px[k * 4 + 2] / 255], i * 3); s.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); pg.setAttribute('aQ', new THREE.BufferAttribute(q, 2)); pg.setAttribute('aC', new THREE.BufferAttribute(c, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(s, 4));
  const ash = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...FU, uPx: { value: 1 } }, vertexShader: `${GLSL} ${relT} ${flap} attribute vec2 aQ; attribute vec3 aC; attribute vec4 aS; uniform float uAsh,uTime,uPx,uLit; varying vec3 vC; varying float vA;
    void main(){ float r=relT(aQ); float age=(uAsh*1.12-r)*2.2+(aS.x-.5)*.05; float a=max(age,0.); vec2 uv=vec2(${BOX[0]},${BOX[1]})+aQ*vec2(${BOX[2] - BOX[0]},${BOX[3] - BOX[1]})+flap(aQ,uTime); vec3 p=unproj(uv,${FZ},${PT},${PA}); float sp=mix(.5,2.6,aS.y*aS.y);
      vec2 w=vec2(noise(p.xy*2.6+vec2(uTime*.35,a*2.)),noise(p.xy*2.6+vec2(9.,uTime*.3-a*2.)))-.5; p.x+=a*sp*1.15+w.x*a*1.3; p.y+=(w.y*1.6+.10)*a+.22*a*a*(aS.z-.35); p.z+=(aS.w-.45)*a*1.6; 
      vec3 g=mix(aC,vec3(.10,.10,.105),smoothstep(0.,.5,a)); vC=g*(uLit*1.1+.15)+vec3(1.,.36,.07)*exp(-a*9.)*step(.0,age)*1.3*step(.72,aS.z); vA=step(.0,age)*(1.-smoothstep(.75,1.9,a+aS.x*.5)); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=uPx*mix(.0016,.0055,aS.x*aS.x)/max(.4,-v.z)*(1.+.6*a); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ if(vA<.01) discard; float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vC,vA*smoothstep(.5,.28,d)); }` }));
  ash.frustumCulled = false; ash.renderOrder = 4; scene.add(ash);

  // rain
  const rn = stage.coarse ? 350 : 900, rp = new Float32Array(rn * 6), re = new Float32Array(rn * 2); for (let i = 0; i < rn; i++) { const a = [Math.random(), Math.random(), Math.random()]; rp.set([...a, ...a], i * 6); re.set([0, 1], i * 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aE', new THREE.BufferAttribute(re, 1));
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uCam: { value: camera.position } }, vertexShader: `attribute float aE; uniform float uTime; uniform vec3 uCam; varying float vA; void main(){ vec3 p=position; float z=1.2+p.z*7.; float y=fract(p.y-uTime*(.95+p.z*.3)); vec3 w=vec3((p.x-.5)*z*1.9+(1.-y)*.55+aE*.030*z*.35,(y-.5)*z*1.15+aE*.10*z*.35,-z); w.xy+=uCam.xy; vA=(.25+.75*p.z)*(1.-aE*.8); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uLit,uCalm,uBolt; varying float vA; void main(){ gl_FragColor=vec4(vec3(.75,.82,.90),vA*.17*uLit*(1.-uCalm)*(1.+uBolt)); }` }));
  rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);

  const api = { scene, camera, hor: .5 }, sw = new THREE.Vector2(); let bolt = 0, next = 3;
  const eye = (u, v, k) => { const p = unproject(u, v, FZ); return [p.x, p.y, -FZ * (1 - 1 / k)]; };
  const far = new THREE.Vector3(), head = new THREE.Vector3(), keys = {};

  api.pitch = (S, T) => (stage.w / stage.h < .8 ? 0 : track([[T.S1 - .3, .030], [T.S1 + .8, .012], [T.Q1, .0]])(S));
  api.update = ({ S, t, dt, pointer, level, T, live }) => {
    const asp = stage.w / stage.h, tall = asp < .8, key = `${tall}`; U.uTime.value = t; U.uPulse.value = level;
    const C = keys[key] || (keys[key] = track(tall ? [[T.S1 - .3, [.18, -.55, .0]], [T.S1 + .8, eye(.56, .43, 1.03)], [T.S1 + 2, eye(.56, .42, 1.10)], [T.Q1 - 1.2, eye(.55, .42, 1.14)], [T.Q1 + .8, eye(.50, .50, 1.03)]]
      : [[T.S1 - .3, [0, -.50, 0]], [T.S1 + .8, eye(.5, .47, 1.03)], [T.S1 + 2, eye(.51, .46, 1.12)], [T.Q1 - 1.2, eye(.505, .465, 1.20)], [T.Q1 + .8, eye(.5, .47, 1.02)]])); const p = C(S);
    sw.x = damp(sw.x, pointer.x, 2.5, dt); sw.y = damp(sw.y, pointer.y, 2.5, dt); camera.position.set(p[0] + sw.x * .10, p[1] - sw.y * .05, p[2]); camera.rotation.set(api.pitch(S, T), -sw.x * .018, Math.sin(t * .3) * .002); camera.aspect = asp; camera.fov = stage.fov(asp, PHOTO.aspect, PHOTO.T, 1.04); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    far.copy(unproject(.5, .5 + .036 * 1.06, 600)).project(camera); api.hor = (far.y + 1) / 2;
    if (live && t > next) { bolt = 1; next = t + 6 + Math.random() * 9; } bolt *= Math.exp(-dt * 5); const a = smooth(T.Q1 - 1.75, T.Q1 - .05, S); U.uBolt.value = Math.max(0, bolt * (.55 + .45 * Math.sin(t * 55))) * (1 - a) * .7; U.uLit.value = track([[T.S1 - .3, .45], [T.S1 + .9, .92], [T.Q1 - 1.6, .86], [T.Q1, .60]])(S); U.uCalm.value = a;
    FU.uAsh.value = a; ash.visible = a > .001; fig.visible = a < .999; ash.material.uniforms.uPx.value = stage.h * stage.dpr * 1.6;
    const on = smooth(T.S1 + .35, T.S1 + 1.05, S); // it stays to the last screen: the page stops on this picture
    tTall.visible = tall && on > .002; for (const me of tWide) me.visible = !tall && on > .002;
    if (on <= .002) return;
    for (const me of [tTall, ...tWide]) me.material.uniforms.uA.value = on;
    const z = 13, half = Math.tan((camera.fov * Math.PI) / 360) * (z + p[2]);
    // where a point of the photo is on the screen, as fractions (0 0 = top left)
    const seen = (u, v) => { head.copy(unproject(u, v, FZ)).project(camera); return [(head.x + 1) / 2, (1 - head.y) / 2]; };
    // put a title with its middle on a point of the screen, h = its height as a fraction of the screen
    const place = (me, x, y, h) => {
      head.set(x * 2 - 1, 1 - y * 2, .5).unproject(camera).sub(camera.position); head.multiplyScalar((-z - camera.position.z) / head.z).add(camera.position);
      me.position.copy(head); me.scale.set(2 * half * h * me.userData.asp, 2 * half * h, 1);
    };
    const menu = 64 / stage.h;
    if (tall) { // between the menu and the top of the head
      const h = Math.max(.1, Math.min(.86 * asp / tTall.userData.asp, seen(.49, .215)[1] + .02 - menu));
      place(tTall, .5, menu + h / 2, h); return;
    }
    const [left, y] = seen(.458, .265), right = seen(.522, .29)[0], room = [left - .036, .964 - right]; // beside the head: left, then right
    const wide = (me) => me.userData.asp * (1 - me.userData.pad) / asp; // width of the letters for a height of 1
    const h = Math.min(.26, Math.max(.13, 2 * (y - menu)), ...tWide.map((me, k) => room[k] / wide(me))), row = Math.max(y, menu + h / 2); // short screens: just under the menu
    place(tWide[0], left - .012 - h * wide(tWide[0]) / 2, row, h); if (tWide[1]) place(tWide[1], right + .012 + h * wide(tWide[1]) / 2, row, h); // one word: on the left only
  };
  return api;
}
