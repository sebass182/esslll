// Renderer + final picture: bloom, light shafts, white-out, lightning, film grain.
import { THREE, GLSL, clamp } from './util.js';

const quadVS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // we convert ourselves in the last pass
  renderer.autoClear = true;
  const coarse = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
  const opt = { type: THREE.HalfFloatType, depthBuffer: true, samples: coarse ? 2 : 4 };
  const rtA = new THREE.WebGLRenderTarget(2, 2, opt), rtB = new THREE.WebGLRenderTarget(2, 2, opt);
  const mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
  const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });

  const mixU = { a: { value: null }, b: { value: null }, uMix: { value: 0 }, uHor: { value: .5 }, uLine: { value: 0 } };
  const down = mat(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
    vec3 s(vec2 o){ return texture2D(t,vUv+o*px).rgb; }
    void main(){ vec3 c=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.2+s(vec2(0))*.2;
      if(first>.5){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.62,1.5,l); } gl_FragColor=vec4(c,1.); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mat(`uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
    void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=w*texture2D(t,vUv+vec2(x,y)*px*1.3).rgb; } gl_FragColor=vec4(c*k,1.); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
  up.blending = THREE.AdditiveBlending; up.transparent = true;

  const u = {
    a: { value: rtA.texture }, b: { value: rtB.texture }, bloom: { value: mips[0].texture }, rayT: { value: mips[1].texture },
    uMix: { value: 0 }, uHor: { value: .5 }, uBloom: { value: .55 }, uWhite: { value: 0 }, uLine: { value: 1 }, uFlash: { value: 0 },
    uFade: { value: 1 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() }, uRays: { value: 0 }, uRayPos: { value: new THREE.Vector2(.5, .7) }, uGrain: { value: 1 }, uVig: { value: 1 },
  };
  const final = mat(`${GLSL}
    uniform sampler2D a,b,bloom,rayT; uniform float uMix,uHor,uBloom,uWhite,uLine,uFlash,uFade,uTime,uRays,uGrain,uVig; uniform vec2 uRes,uRayPos; varying vec2 vUv;
    vec3 tone(vec3 c){ // keeps the photos as they are, rolls off only the highlights
      vec3 x=max(c-.72,0.); return mix(c,.72+.28*(1.-exp(-x*2.2)),step(.72,c)); }
    void main(){
      vec3 c=texture2D(a,vUv).rgb;
      if(uMix>.001){ // the next world opens from the horizon
        float d=abs(vUv.y-uHor); float m=smoothstep(0.,.25,uMix*1.35-d*1.0-.06*noise(vec2(vUv.x*6.,uTime*.4))); c=mix(c,texture2D(b,vUv).rgb,m); }
      c+=texture2D(bloom,vUv).rgb*uBloom;
      if(uRays>.001){ vec2 d=(uRayPos-vUv)/22.; vec2 p=vUv+d*hash(gl_FragCoord.xy+uTime); vec3 r=vec3(0); float w=1.; for(int i=0;i<22;i++){ r+=texture2D(rayT,p).rgb*w; w*=.94; p+=d; } c+=r/22.*uRays; }
      c+=uFlash*(vec3(.55,.66,.8)*(.35+.5*c)+c*1.6);
      c=tone(c);
      vec2 q=vUv-.5; c*=1.-uVig*.55*smoothstep(.35,.95,length(q*vec2(1.,.9)));
      // white-out that closes down to the horizon line
      if(uWhite>.001){ vec3 bone=vec3(.905,.879,.83); float h=uLine; float d=abs(vUv.y-uHor);
        float full=uWhite; float half_=max(h*1.1,.0012); float aa=1.5/uRes.y; float inl=1.-smoothstep(half_-aa,half_+aa,d);
        float x=1.-smoothstep(.30+h*2.,.56+h*2.,abs(vUv.x-.5));
        float glow=exp(-d*mix(34.,3.,h))*.55*(1.-h);
        vec3 w=mix(c, bone, clamp(inl*mix(1.,x,1.-h)+glow*x,0.,1.)); c=mix(c,w,full); }
      c=pow(max(c,0.),vec3(1./2.2));
      float g=hash(gl_FragCoord.xy*.71+fract(uTime*7.)*91.)-.5; c+=g*.042*uGrain*(1.-.5*dot(c,vec3(.33)));
      gl_FragColor=vec4(c*uFade,1.);
    }`, u);

  const stage = { renderer, u, w: 2, h: 2, dpr: 1, coarse, rtA, rtB, quality: 1 };
  const cap = coarse ? 1.5 : 1.75;
  stage.resize = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    let dpr = Math.min(devicePixelRatio || 1, cap); const px = w * h * dpr * dpr, max = coarse ? 1.5e6 : 3.2e6; if (px > max) dpr *= Math.sqrt(max / px);
    dpr *= stage.quality; stage.w = w; stage.h = h; stage.dpr = dpr;
    renderer.setPixelRatio(1); renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    const W = Math.round(w * dpr), H = Math.round(h * dpr); rtA.setSize(W, H); rtB.setSize(W, H); u.uRes.value.set(W, H);
    mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
  };
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };
  stage.render = (A, B, mix) => { // A, B: { scene, camera, overlay }
    for (const [s, rt] of [[A, rtA], [mix > .001 ? B : null, rtB]]) {
      if (!s) continue; renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.render(s.scene, s.camera);
      if (s.overlay) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(s.overlay.scene, s.overlay.camera); renderer.autoClear = true; }
    }
    u.uMix.value = B ? clamp(mix) : 0;
    const src = mix > .6 && B ? rtB : rtA; let prev = src;
    mips.forEach((m, i) => { down.uniforms.t.value = prev.texture; down.uniforms.px.value.set(1 / prev.width, 1 / prev.height); down.uniforms.first.value = i ? 0 : 1; pass(down, m); prev = m; });
    renderer.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = .85; pass(up, mips[i - 1]); }
    renderer.autoClear = true; pass(final, null);
  };
  // Field of view so the photo always covers the screen.
  stage.fov = (aspect, photoAspect, T, zoom = 1) => { const t = (aspect > photoAspect ? (T * photoAspect) / aspect : T) / zoom; return (Math.atan(t) * 360) / Math.PI; };
  return stage;
}
