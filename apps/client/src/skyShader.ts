// The whole sky in one fragment shader (Conductor holodeck t-105). It is drawn
// into a small equirectangular texture, not per screen pixel, so its cost is
// set by the texture size and refresh rate (skyModel SKY_TIERS) and not by the
// headset's resolution. vUV.x is longitude (0..1 = 0..2π), vUV.y is latitude
// (0 = straight down, 1 = straight up); skyDome.ts builds a dome with exactly
// that mapping. Written as WebGL1 GLSL; Babylon upgrades it for WebGL2.
//
// Every preset is its own pattern, not a recolour. Motion stays in the sky:
// below the horizon every preset settles into a still, dark ground haze so the
// room keeps a steady reference. Original work; no third-party shader code.
export const SKY_SHADER_NAME = 'holodeckSky'

export const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
// x is the sky being left, y the sky being entered; the two cross-fade on skyBlend.
uniform vec2 skyTimes;
uniform vec2 skySeeds;
uniform float skyFlow;
uniform float skyPresetA;
uniform float skyPresetB;
uniform float skyBlend;
float skyTime;
float skySeed;
uniform float skyOctaves;
uniform float skyHue;
uniform float skyMorph;
uniform float skyVivid;
uniform vec3 skyTint;
uniform vec4 skyPulse;
// The colour of the harmony, and how much of it the calm skies take on; the psychedelic ones turn by skyHue.
uniform vec4 skyTone;
uniform vec4 skySong;
uniform vec3 skyVoiceA;
uniform vec3 skyVoiceB;
uniform vec3 skyVoiceC;

const float PI = 3.14159265;
const float TAU = 6.2831853;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21) + skySeed * 0.137);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973) + skySeed * 0.0713);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float amp = 0.5;
  float sum = 0.0;
  for (int i = 0; i < 5; i++) {
    if (float(i) >= skyOctaves) break;
    sum += amp * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    amp *= 0.5;
  }
  return sum;
}
vec2 rot(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
vec3 pal(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return a + b * cos(TAU * (c * t + d));
}
vec3 rainbow(float t) {
  return pal(t + skyHue, vec3(0.52, 0.5, 0.54), vec3(0.48, 0.46, 0.46), vec3(1.0, 1.0, 1.0), vec3(0.0, 0.33, 0.67));
}
// Zenith-centred polar coordinates: x = angle around, y = 0 overhead .. 1 at the horizon.
vec2 polar(vec3 d) {
  return vec2(atan(d.z, d.x), acos(clamp(d.y, -1.0, 1.0)) / (0.5 * PI));
}
float starLayer(vec3 d, float scale, float density) {
  vec3 q = d * scale;
  vec3 id = floor(q);
  vec3 f = fract(q) - 0.5;
  float pick = hash31(id);
  vec3 jitter = vec3(hash31(id + 7.1), hash31(id + 13.7), hash31(id + 21.3)) - 0.5;
  float dist = length(f - jitter * 0.6);
  float twinkle = 0.75 + 0.25 * sin(skyTime * (1.0 + 3.0 * pick) + pick * 40.0);
  return step(1.0 - density, pick) * smoothstep(0.16, 0.0, dist) * twinkle;
}
vec3 clouds(vec3 d, vec3 base, vec3 lit, vec3 shade, float cover, float speed) {
  float up = max(d.y, 0.0);
  vec2 p = d.xz / (up + 0.22) * 1.15 + vec2(skyTime * speed, skyTime * speed * 0.37);
  float body = fbm(p);
  float wisps = fbm(p * 2.7 + vec2(-skyTime * speed * 0.6, 4.0));
  float amount = smoothstep(cover, cover + 0.26, body * 0.75 + wisps * 0.35 + 0.05 * skyPulse.x);
  amount *= smoothstep(0.0, 0.16, d.y);
  vec3 tone = mix(shade, lit, smoothstep(0.25, 0.8, body + 0.12 * skyPulse.y));
  return mix(base, tone, amount);
}

vec3 skyDay(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 zenith = vec3(0.16, 0.42, 0.86);
  vec3 horizon = vec3(0.72, 0.86, 0.96);
  vec3 col = mix(horizon, zenith, pow(up, 0.55));
  vec3 sun = normalize(vec3(0.45, 0.62, 0.64));
  float glow = max(dot(d, sun), 0.0);
  col += vec3(1.0, 0.9, 0.7) * (pow(glow, 220.0) * 1.4 + pow(glow, 9.0) * (0.22 + 0.2 * skyPulse.w));
  col = clouds(d, col, mix(vec3(1.0, 0.99, 0.96), skyTone.rgb, 0.4 * skyTone.a), mix(vec3(0.62, 0.69, 0.8), skySong.rgb, 0.45 * skySong.a), 0.42, 0.012);
  return col;
}
vec3 skySunset(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 col = pal(up * 0.55 + 0.02 * skyPulse.z, vec3(0.56, 0.36, 0.42), vec3(0.44, 0.3, 0.3), vec3(0.9, 0.8, 0.7), vec3(0.02, 0.2, 0.42));
  col = mix(col, vec3(0.12, 0.1, 0.3), smoothstep(0.35, 1.0, up));
  vec3 sun = normalize(vec3(-0.7, 0.07, 0.71));
  float glow = max(dot(d, sun), 0.0);
  col += vec3(1.0, 0.55, 0.22) * (pow(glow, 90.0) * 1.3 + pow(glow, 5.0) * (0.35 + 0.25 * skyPulse.w));
  col = clouds(d, col, mix(vec3(1.0, 0.62, 0.5), skyTone.rgb, 0.6 * skyTone.a), mix(vec3(0.34, 0.2, 0.36), skySong.rgb * 0.6, 0.6 * skySong.a), 0.46, 0.007);
  return col;
}
vec3 skyStars(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 col = mix(vec3(0.06, 0.07, 0.19), vec3(0.008, 0.01, 0.045), pow(up, 0.6));
  // A soft river of dust across the sky, tilted off the horizon.
  vec3 axis = normalize(vec3(0.35, 0.8, -0.48));
  float lane = 1.0 - abs(dot(d, axis));
  float dust = fbm(vec2(dot(d, vec3(0.92, -0.3, 0.18)), dot(d, vec3(0.0, 0.52, 0.86))) * 3.4 + dot(d, axis) * 6.0 + 3.0);
  float river = pow(lane, 7.0) * (0.35 + 0.9 * dust);
  col += mix(vec3(0.25, 0.3, 0.75), vec3(0.75, 0.4, 0.8), dust) * (1.0 - skyTone.a) * river * (0.32 + 0.2 * skyPulse.y);
  // The song's colour lies in the thin of the river, and the chord in the thick of it.
  col += mix(mix(skyTone.rgb, skySong.rgb, skySong.a), skyTone.rgb, smoothstep(0.35, 0.65, dust)) * skyTone.a * river * (0.32 + 0.2 * skyPulse.y);
  float stars = starLayer(d, 22.0, 0.2) * 1.3 + 0.7 * starLayer(d, 41.0, 0.14) + river * starLayer(d, 63.0, 0.3);
  col += vec3(0.9, 0.95, 1.0) * stars * (0.9 + 0.9 * skyPulse.z + 0.5 * skyPulse.w) * smoothstep(-0.02, 0.1, d.y);
  // Two moons, lit from the same side.
  vec3 light = normalize(vec3(0.5, 0.3, -0.4));
  vec3 moonA = normalize(vec3(-0.5, 0.56, 0.66));
  vec3 moonB = normalize(vec3(0.62, 0.36, 0.34));
  float a = dot(d, moonA);
  float b = dot(d, moonB);
  vec3 na = normalize(d - moonA * a * 0.985);
  vec3 nb = normalize(d - moonB * b * 0.994);
  float discA = smoothstep(0.9925, 0.9935, a);
  float discB = smoothstep(0.9972, 0.9978, b);
  float craters = 0.82 + 0.18 * vnoise(d.xy * 60.0);
  col = mix(col, vec3(0.93, 0.9, 0.82) * craters * (0.35 + 0.65 * smoothstep(-0.3, 0.6, dot(na, light))), discA);
  col = mix(col, vec3(0.62, 0.82, 0.95) * (0.3 + 0.7 * smoothstep(-0.3, 0.6, dot(nb, light))), discB);
  col += vec3(0.8, 0.85, 1.0) * (pow(max(a, 0.0), 300.0) + 0.6 * pow(max(b, 0.0), 700.0)) * (0.2 + 0.25 * skyPulse.w);
  return col;
}
vec3 skyAurora(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 col = mix(vec3(0.03, 0.1, 0.14), vec3(0.005, 0.015, 0.05), pow(up, 0.5));
  col += vec3(0.8, 0.9, 1.0) * starLayer(d, 34.0, 0.12) * 0.7 * smoothstep(0.0, 0.2, d.y);
  // Curtains are ribbons on a plane overhead: a sharp lower hem with rays fading upward.
  vec2 p = d.xz / (up + 0.32);
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 q = rot(p, 0.9 + fi * 1.1) * (0.8 + 0.15 * fi);
    float sway = sin(q.x * 0.9 + skyTime * (0.04 + 0.015 * fi) + fi * 2.0 + skyFlow * 0.5) * 0.55 + fbm(q * 0.6 + fi * 7.0 + skyTime * 0.01) * 1.3;
    float c = q.y + sway - 0.9 + fi * 0.75;
    float hem = smoothstep(0.0, 0.05, c) * exp(-c * (2.6 - 0.5 * skyPulse.x));
    float rays = 0.45 + 0.55 * vnoise(vec2(q.x * 11.0 + fi * 9.0 + sway * 3.0, skyTime * 0.35 + fi));
    float amount = hem * rays * (0.6 + 0.8 * skyPulse.x + 0.35 * skyPulse.w);
    vec3 curtain = mix(vec3(0.12, 1.0, 0.5), vec3(0.6, 0.28, 1.0), clamp(c * 0.9 + 0.15 * fi + 0.25 * skyPulse.z, 0.0, 1.0));
    // Each curtain takes one note of the chord.
    vec3 voice = i == 0 ? skyVoiceA : i == 1 ? skyVoiceB : skyVoiceC;
    glow += mix(curtain, voice * dot(curtain, vec3(0.45, 0.45, 0.45)), skyTone.a) * amount;
  }
  col += glow * smoothstep(0.02, 0.3, d.y) * 0.9;
  col += vec3(0.08, 0.4, 0.3) * smoothstep(0.3, 0.0, d.y) * 0.3 * (1.0 + skyPulse.y);
  return col;
}
vec3 skyKaleidoscope(vec3 d) {
  vec2 pc = polar(d);
  float wedge = TAU / 8.0;
  float a = abs(mod(pc.x + skyTime * 0.02 + skyMorph * 1.3, wedge) - 0.5 * wedge);
  vec2 p = pc.y * vec2(cos(a), sin(a)) * (2.5 + 0.6 * skyMorph);
  float t = skyTime * 0.09 + skyFlow;
  vec3 col = vec3(0.0);
  float weight = 0.6;
  float glint = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    p = abs(p) - vec2(0.56 + 0.05 * skyPulse.x, 0.31 + 0.1 * skyMorph);
    p = rot(p, 0.7 + t * 0.3 + fi * 0.5);
    float facet = abs(p.x) + 0.7 * abs(p.y);
    float bands = smoothstep(-0.25, 0.25, cos(facet * 8.0 - t * 2.0 + fi));
    col += weight * rainbow(facet * 0.3 + fi * 0.23 - t * 0.2 + 0.08 * skyPulse.z) * (0.3 + 0.7 * bands);
    glint += weight * smoothstep(0.035, 0.0, min(abs(p.x), abs(p.y)));
    weight *= 0.66;
  }
  col += rainbow(length(p) + 0.4) * glint * (0.45 + 0.6 * skyPulse.w);
  col *= 0.8 + 0.2 * smoothstep(0.0, 0.2, pc.y);
  return col;
}
vec3 skyPlasma(vec3 d) {
  vec3 p = d * (2.4 + 0.5 * skyMorph);
  float t = skyTime * 0.11 + skyFlow;
  for (int i = 0; i < 3; i++) {
    p += sin(p.yzx * (1.6 + 0.2 * float(i)) + t * vec3(0.9, 1.1, 0.7) + float(i) * 1.7) * (0.55 + 0.25 * skyPulse.x);
  }
  float v = 0.5 + 0.5 * sin(p.x + p.y * 1.3 + p.z * 0.7);
  float ridge = pow(1.0 - abs(sin((p.x - p.z) * 1.5 + t)), 5.0);
  vec3 col = rainbow(v * 0.8 + 0.08 * p.z + 0.1 * skyPulse.z);
  col = mix(col * 0.55, col, v);
  col += rainbow(v + 0.5) * ridge * (0.25 + 0.3 * skyPulse.w);
  return col;
}
vec3 skyTunnel(vec3 d) {
  vec2 pc = polar(d);
  float depth = 1.0 / (pc.y + 0.12);
  float t = skyTime * 0.16 + skyFlow * 1.4;
  float twist = pc.x + depth * (0.35 + 0.5 * skyMorph) + skyTime * 0.03;
  float rings = sin(depth * 5.0 - t * 3.0);
  float spokes = sin(twist * 8.0);
  float cells = rings * spokes;
  vec3 col = rainbow(depth * 0.11 - t * 0.15 + 0.12 * step(0.0, cells));
  col *= 0.42 + 0.4 * smoothstep(-0.15, 0.15, cells);
  float edge = pow(1.0 - min(abs(rings), abs(spokes)), 10.0);
  col += rainbow(depth * 0.11 + 0.5) * edge * (0.35 + 0.5 * skyPulse.w + 0.3 * skyPulse.x);
  float core = smoothstep(0.2, 0.0, pc.y);
  col = mix(col, vec3(1.0, 0.97, 0.9) * (0.6 + 0.3 * skyPulse.x), core * 0.75);
  col *= mix(1.0, 0.55, smoothstep(0.55, 1.0, pc.y));
  return col;
}
vec3 skyBloom(vec3 d) {
  vec2 pc = polar(d);
  float t = skyTime * 0.07 + skyFlow * 0.6;
  vec3 col = vec3(0.03, 0.01, 0.08) + rainbow(pc.y * 0.3 + 0.6) * 0.12;
  float scale = 1.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float petals = 5.0 + fi * 3.0;
    float spin = t * (fi * 0.5 - 1.0) + skyMorph * fi * 0.4;
    float rim = (0.16 + 0.17 * fi) * (1.0 + 0.22 * cos(petals * pc.x + spin * 3.0) + 0.06 * skyPulse.x);
    float dist = abs(pc.y * scale - rim);
    float line = 0.012 / (dist + 0.012);
    float fill = smoothstep(rim, rim - 0.12, pc.y * scale) * 0.22;
    col += rainbow(fi * 0.17 + pc.y * 0.5 - t * 0.5) * (line * (0.55 + 0.5 * skyPulse.w) + fill * (0.5 + 0.5 * skyPulse.y));
  }
  float pollen = starLayer(d, 30.0, 0.12) * smoothstep(0.1, 0.4, d.y);
  col += vec3(1.0, 0.9, 0.6) * pollen * (0.4 + skyPulse.z);
  return col;
}

vec3 preset(float id, vec3 d) {
  if (id < 0.5) return skyDay(d);
  if (id < 1.5) return skySunset(d);
  if (id < 2.5) return skyStars(d);
  if (id < 3.5) return skyAurora(d);
  if (id < 4.5) return skyKaleidoscope(d);
  if (id < 5.5) return skyPlasma(d);
  if (id < 6.5) return skyTunnel(d);
  return skyBloom(d);
}
vec3 grounded(float id, vec3 d) {
  // Sample the pattern no lower than just above the horizon, then sink it into a still haze.
  vec3 above = normalize(vec3(d.x, max(d.y, 0.02), d.z));
  vec3 col = preset(id, above);
  float calm = step(id, 3.5);
  col = mix(vec3(dot(col, vec3(0.3, 0.5, 0.2))), col, mix(skyVivid, 1.0, calm * 0.6));
  vec3 haze = mix(col, skyTint * 1.6 + 0.04, 0.55);
  vec3 ground = skyTint * 0.55 + 0.01;
  col = mix(haze, col, smoothstep(0.0, 0.14, d.y));
  return mix(ground, col, smoothstep(-0.3, 0.0, d.y));
}

void main(void) {
  float lon = vUV.x * TAU;
  float lat = (vUV.y - 0.5) * PI;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  skyTime = skyTimes.x;
  skySeed = skySeeds.x;
  vec3 col = grounded(skyPresetA, d);
  if (skyBlend > 0.001) {
    skyTime = skyTimes.y;
    skySeed = skySeeds.y;
    col = mix(col, grounded(skyPresetB, d), skyBlend);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`
