/*
 * The GPU twin of field.ts: the height of the realistic land for every sample
 * of a terrain level, drawn into that level's height texture (terrain.ts).
 * Keep the two in step: same segments, same rules, same numbers.
 *
 * Output per texel: height (m), rock (+) or level shoulder (-), how much of a
 * desert (0..1), how real the land is (0: another world's flat land).
 */
import { worldSlot } from '../../core/groundField';
import { LAND, MAX_GF, MAX_SEGS, SEAM, type LandLook } from './field';

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const look = (l: LandLook) => `${f(l.leftHigh)}, ${f(l.leftRise)}, ${f(l.rightDeep)}, ${f(l.farHigh)}`;

export const HEIGHT_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const HEIGHT_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uData;
uniform sampler2D uRelief;
uniform int uSegN;
uniform int uGFN;
uniform vec2 uOrigin;
uniform vec2 uCorner;
uniform float uCell;
out highp vec4 outC;
#define MAXS ${MAX_SEGS}
#define MAXG ${MAX_GF}
#define SLOT_M ${worldSlot('mountains')}
#define SLOT_D ${worldSlot('desert')}
const float FAR = 1e5;
const vec4 LOOK_M = vec4(${look(LAND.mountains)});
const vec4 LOOK_D = vec4(${look(LAND.desert)});
const vec4 LAND_M = vec4(${f(LAND.mountains.relief)}, ${f(LAND.mountains.terrace)}, ${f(LAND.mountains.offX)}, ${f(LAND.mountains.offZ)});
const vec4 LAND_D = vec4(${f(LAND.desert.relief)}, ${f(LAND.desert.terrace)}, ${f(LAND.desert.offX)}, ${f(LAND.desert.offZ)});

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float relief(vec2 w) {
  vec2 p = w / 4.0;
  vec2 fl = floor(p);
  vec2 t = p - fl;
  ivec2 i = ivec2(fl);
  float a = texelFetch(uRelief, ivec2(i.x & 511, i.y & 511), 0).r;
  float b = texelFetch(uRelief, ivec2((i.x + 1) & 511, i.y & 511), 0).r;
  float c = texelFetch(uRelief, ivec2(i.x & 511, (i.y + 1) & 511), 0).r;
  float d = texelFetch(uRelief, ivec2((i.x + 1) & 511, (i.y + 1) & 511), 0).r;
  return a + (b - a) * t.x + (c - a) * t.y + (a - b - c + d) * t.x * t.y;
}

float sideBias(vec4 lk, float v) {
  float lat = abs(v);
  return v < 0.0
    ? lk.x * (1.0 - exp(-lat / lk.y))
    : -lk.z * smoothstep(8.0, 120.0, lat) + lk.w * smoothstep(220.0, 900.0, lat);
}

float freeLand(float r, float bias, float dTrack, vec4 land) {
  float near = 0.12 + 0.88 * smoothstep(12.0, 260.0, dTrack);
  float h = bias + (r - 0.38) * land.x * near;
  if (land.y > 0.0) {
    float st = land.y;
    float fv = h / st;
    float fl = floor(fv);
    float stepped = (fl + smoothstep(0.7, 0.95, fv - fl)) * st;
    h += (stepped - h) * smoothstep(8.0, 30.0, dTrack);
  }
  return h;
}

float cover(float y, float lat) { return y + 11.0 - max(0.0, lat - 6.5) * 1.0; }

float wallRise(float e, float steep) {
  return e <= 0.0 ? 0.0 : e < 1.2 ? -0.35 * sin(e / 1.2 * 3.14159265) : (e - 1.2) * steep;
}

float valleyDrop(float a, float rim, float flo, float depth) {
  if (a >= rim) return (a - rim) * 3.0;
  if (a <= flo) return -depth;
  float k = (a - flo) / (rim - flo);
  return -depth * (0.5 + 0.5 * cos(3.14159265 * pow(k, 2.2)));
}

void main() {
  vec2 q = uCorner + (gl_FragCoord.xy - 0.5) * uCell;
  vec2 w = uOrigin + q;

  // Which world owns this land (the ground field, as on the old ground).
  float dM = 1e6, dD = 1e6, dO = 1e6;
  for (int i = 0; i < MAXG; i++) {
    if (i >= uGFN) break;
    vec4 p = texelFetch(uData, ivec2(i, 3), 0);
    float dd = distance(q, p.xy) + p.w;
    int slot = int(p.z + 0.5);
    if (slot == SLOT_M) dM = min(dM, dd);
    else if (slot == SLOT_D) dD = min(dD, dd);
    else dO = min(dO, dd);
  }
  float dR = min(dM, dD);
  if (dR > 9e5) { outC = vec4(0.0, 0.0, 0.0, 0.0); return; }
  float real = clamp(0.5 + (dO - dR) / ${f(2 * SEAM)}, 0.0, 1.0);
  float desert = clamp(0.5 + (dM - dD) / 60.0, 0.0, 1.0);
  if (real <= 0.0) { outC = vec4(0.0, 0.0, desert, 0.0); return; }

  float lSoft = -FAR, u = FAR, lHard = -FAR, shelf = 0.0;
  float biasM = 0.0, biasD = 0.0, wsum = 1e-6, dTrack = 1e6;
  for (int k = 0; k < MAXS; k++) {
    if (k >= uSegN) break;
    vec4 s0 = texelFetch(uData, ivec2(k, 0), 0);
    vec2 A = s0.xy;
    vec2 ab = s0.zw - A;
    float len2 = max(dot(ab, ab), 1e-6);
    float tr = dot(q - A, ab) / len2;
    float t = clamp(tr, 0.0, 1.0);
    float d = length(q - (A + ab * t));
    // Nothing reaches this far (a valley's open end is a segment of its own): skip the rest.
    if (d > 700.0) continue;
    vec4 s1 = texelFetch(uData, ivec2(k, 1), 0);
    vec4 s2 = texelFetch(uData, ivec2(k, 2), 0);
    float len = sqrt(len2);
    float v = (ab.x * (q.y - A.y) - ab.y * (q.x - A.x)) / len;
    float over = max(max(-tr, tr - 1.0), 0.0) * len;
    int kind = int(s1.z + 0.5);
    float y = mix(s1.x, s1.y, t);
    bool right = v >= 0.0;
    if (kind <= 4 || kind == 8) {
      dTrack = min(dTrack, d + (kind == 8 ? 10.0 : 0.0));
      float wt = exp(-d / 70.0) * exp(-over / 120.0) * (kind == 8 ? 0.6 : 1.0);
      biasM += wt * sideBias(LOOK_M, v);
      biasD += wt * sideBias(LOOK_D, v);
      wsum += wt;
    }
    float sl = -FAR, su = FAR, sh = -FAR, ss = 0.0;
    if (kind <= 1 || kind == 3) {
      float flt = right ? s2.x : s2.y;
      float e = d - flt;
      float up = right ? (e <= 0.0 ? 0.0 : e < 30.0 ? e * 0.16 : 4.8 + (e - 30.0) * 0.6) : wallRise(e, s1.w);
      float fill = max(0.0, e) * 0.72;
      bool covered = kind == 3 && !right && over < 0.01;
      sl = y - 0.32 - fill;
      su = covered ? FAR : y - 0.32 + up;
      sh = covered ? cover(y, abs(v)) : d < flt - 0.5 ? y - 0.32 : -FAR;
      ss = 1.0 - smoothstep(flt, flt + 2.5, d);
    } else if (kind == 2) {
      sh = over < 0.01 ? cover(y + mix(s2.z, s2.w, t), abs(v)) : -FAR;
    } else if (kind == 4) {
      float e = d - 7.0;
      su = e <= 0.0 ? y - 3.0 : y - 3.0 + e * (right ? 0.5 : 1.2);
    } else if (kind == 5) {
      float e = d - (s1.w + 1.4);
      sl = y - 0.05 - max(0.0, e) * 0.8;
      su = y - 0.05 + max(0.0, e) * 0.55;
      sh = e < -0.4 ? y - 0.05 : -FAR;
      ss = 1.0 - smoothstep(s1.w + 1.4, s1.w + 3.5, d);
    } else if (kind == 6) {
      float rim = mix(s2.x, s2.y, t);
      float flo = mix(s2.z, s2.w, t);
      su = y + valleyDrop(d, rim, flo, s1.w);
    } else if (kind == 8) {
      float wd = mix(s1.w, s2.x, t);
      float e = d - (right ? 6.0 : 7.6) - wd;
      float up = right ? (e <= 0.0 ? 0.0 : e < 30.0 ? e * 0.16 : 4.8 + (e - 30.0) * 0.6) : max(0.0, e) * 1.2;
      su = y - 0.32 + up;
    } else if (kind == 7) {
      vec2 dv = q - (A + ab * t);
      float ang = atan(dv.y, dv.x);
      float lobes = 1.0 + 0.3 * sin(3.0 * ang + s2.y) + 0.14 * sin(7.0 * ang + 2.0 * s2.y) + 0.06 * sin(13.0 * ang + s2.y);
      float kk = max(0.0, 1.0 - d / (s1.w * lobes));
      sl = y + s2.x * pow(kk, 1.4);
    }
    lSoft = smax(lSoft, sl, 2.0);
    u = smin(u, su, 3.0);
    lHard = max(lHard, sh);
    shelf = max(shelf, ss);
  }
  float freeM = desert < 1.0 ? freeLand(relief(w + LAND_M.zw), biasM / wsum, dTrack, LAND_M) : 0.0;
  float freeD = desert > 0.0 ? freeLand(relief(w + LAND_D.zw), biasD / wsum, dTrack, LAND_D) : 0.0;
  float free = mix(freeM, freeD, desert);
  float h1 = smax(free, lSoft, 2.0);
  float h2 = smin(h1, u, 3.0);
  float h3 = max(h2, lHard);
  float k = smoothstep(0.05, 0.95, real);
  float rock = clamp((h1 - h2) / 3.0, 0.0, 1.0);
  outC = vec4(h3 * k, rock - shelf, desert, real);
}`;
