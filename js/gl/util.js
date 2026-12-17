// Small helpers shared by every scene.
import * as THREE from '../../vendor/three.module.min.js';
export { THREE };

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// track([[position, value], ...]) → function(position). Values are numbers or arrays, eased between keys.
export function track(keys) {
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (s < keys[i][0]) {
        const [a, va] = keys[i - 1], [b, vb, ease] = keys[i];
        let t = (s - a) / (b - a);
        t = ease === 'in' ? t * t * t : ease === 'out' ? 1 - (1 - t) ** 3 : ease === 'lin' ? t : t * t * (3 - 2 * t);
        return Array.isArray(va) ? va.map((x, k) => lerp(x, vb[k], t)) : lerp(va, vb, t);
      }
    }
    return keys[keys.length - 1][1];
  };
}

export function rng(seed) { // repeatable random numbers, so the window looks the same on every visit
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const loader = new THREE.TextureLoader();
export const progress = { total: 0, done: 0, on: null };
export function tex(url, { srgb = true, mip = true, renderer } = {}) {
  progress.total++;
  return new Promise((ok) => {
    const fin = (t) => { progress.done++; progress.on && progress.on(progress.done / progress.total); ok(t); };
    loader.load(url, (t) => {
      t.flipY = false; // every picture uses v = 0 at the top
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.anisotropy = 4; renderer && renderer.initTexture(t); fin(t);
    }, undefined, () => { console.warn('missing picture', url); fin(new THREE.Texture()); });
  });
}

// The three photos share one virtual camera: 35° vertical field of view, 1200 x 896.
export const PHOTO = { aspect: 1200 / 896, T: Math.tan((17.5 * Math.PI) / 180) };
// photo position (u right, v down, 0..1) at a distance z (metres) → world position
export const unproject = (u, v, z) => new THREE.Vector3((u - 0.5) * 2 * PHOTO.T * PHOTO.aspect * z, (0.5 - v) * 2 * PHOTO.T * z, -z);

export const GLSL = /* glsl */`
#define PI 3.14159265
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
vec3 unproj(vec2 uv, float z, float T, float A){ return vec3((uv.x-.5)*2.*T*A*z, (.5-uv.y)*2.*T*z, -z); }
`;

// Flat grid whose vertices are pushed to the depth of the photo.
export function photoGrid(nx, ny, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, 1 - uv.getY(i)));
  return g;
}
