// The Infinite Gallery's panoramas in one fragment shader (t-032 Phase 2). It
// is drawn once into an equirectangular texture when an environment is chosen,
// never per frame, so it can afford detail and costs the headset nothing
// afterwards. vUV.x is longitude (0..1 = 0..2π), vUV.y latitude (0 straight
// down, 1 straight up), the mapping skyDome.ts uses. All noise is sampled in
// three dimensions along the view direction, so there is no seam and no
// pinching overhead. Original work; no third-party shader code.
export const GALLERY_ENVIRONMENT_SHADER = 'holodeckGalleryEnvironment'

export const GALLERY_ENVIRONMENT_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform float environmentKind;

const float PI = 3.14159265;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += amp * noise(p);
    p = p * 2.03 + vec3(17.1, 9.2, 5.7);
    amp *= 0.5;
  }
  return sum;
}

// Billowing clouds of gas: dark in the folds, burning along their edges.
vec3 cosmic(vec3 d) {
  vec3 col = mix(vec3(0.012, 0.012, 0.05), vec3(0.05, 0.03, 0.13), smoothstep(-0.7, 0.8, d.y + 0.5 * d.x));
  vec3 q = d * 1.7 + vec3(4.0, 1.0, 7.0);
  vec3 warp = vec3(fbm(q), fbm(q + 5.2), fbm(q + 9.7)) - 0.48;
  float body = fbm(q * 1.25 + warp * 2.6);
  float fine = fbm(q * 3.4 + warp * 3.8 + 2.0);
  float density = smoothstep(0.42, 0.72, body * 0.8 + fine * 0.26);
  float edge = smoothstep(0.40, 0.52, body) * (1.0 - smoothstep(0.52, 0.66, body));
  float warm = smoothstep(0.40, 0.62, fbm(d * 1.3 + 21.0));
  vec3 gas = mix(vec3(0.20, 0.10, 0.42), vec3(0.44, 0.16, 0.38), warm);
  vec3 rim = mix(vec3(0.42, 0.40, 0.95), vec3(1.0, 0.56, 0.30), warm);
  col = mix(col, gas * (0.35 + 1.1 * fine), density * 0.85);
  col += rim * edge * (0.25 + 1.1 * fine * fine) * 0.95;
  col += vec3(1.0, 0.80, 0.62) * pow(edge * fine * 1.6, 3.0) * 0.55;
  // One teal bloom, low to the left.
  float bloom = max(dot(d, normalize(vec3(-0.75, -0.12, 0.62))), 0.0);
  col += vec3(0.10, 0.55, 0.55) * pow(bloom, 14.0) * (0.35 + fine);
  // Dust of faint stars; the bright ones are drawn as points in front.
  vec3 cell = floor(d * 190.0);
  float star = step(0.988, hash(cell)) * smoothstep(0.55, 0.0, length(fract(d * 190.0) - 0.5));
  col += vec3(0.8, 0.85, 1.0) * star * 0.7 * (1.0 - density * 0.7);
  return col;
}

// Light falling from the surface, blue deepening to black, a reef far below.
vec3 oceanic(vec3 d) {
  float h = d.y;
  vec3 col = mix(vec3(0.004, 0.030, 0.085), vec3(0.010, 0.150, 0.310), smoothstep(-0.75, 0.15, h));
  col = mix(col, vec3(0.045, 0.40, 0.60), smoothstep(0.05, 0.85, h));
  vec3 sun = normalize(vec3(0.12, 0.93, 0.34));
  float toSun = max(dot(d, sun), 0.0);
  col += vec3(0.35, 0.75, 0.80) * pow(toSun, 7.0) * 0.75 + vec3(0.9, 1.0, 0.95) * pow(toSun, 60.0) * 0.8;
  // Shafts: noise that depends only on the angle around the sun.
  vec3 side = normalize(cross(sun, vec3(0.0, 0.0, 1.0)));
  vec3 other = cross(sun, side);
  vec2 around = normalize(vec2(dot(d, side), dot(d, other)) + 1e-5);
  float shaft = smoothstep(0.42, 0.80, noise(vec3(around * 7.0, 3.0)) * 0.65 + noise(vec3(around * 17.0, 8.0)) * 0.35);
  float fall = smoothstep(-0.55, 0.65, h) * (1.0 - smoothstep(0.93, 0.995, toSun));
  col += vec3(0.16, 0.42, 0.50) * shaft * fall * (0.35 + 0.9 * pow(toSun, 1.5));
  // Ripples of the surface overhead.
  if (h > 0.35) {
    vec2 p = d.xz / h * 3.0;
    float ripple = 1.0 - abs(2.0 * noise(vec3(p * 1.6, 1.0)) - 1.0);
    ripple *= 1.0 - abs(2.0 * noise(vec3(p * 2.7 + 4.0, 2.0)) - 1.0);
    col += vec3(0.45, 0.85, 0.85) * pow(ripple, 3.0) * smoothstep(0.35, 0.8, h) * 0.8;
  }
  col += vec3(0.0, 0.05, 0.07) * (fbm(d * 3.0) - 0.45) * 2.0;
  // Layers of reef, each nearer one darker, with living colour along the crests.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec3 r = normalize(vec3(d.x, 0.0, d.z) + 1e-5);
    float crest = -0.20 - 0.17 * fi + 0.20 * (fbm(r * (3.0 + fi) + fi * 11.0) - 0.45) + 0.05 * noise(r * 26.0 + fi * 5.0);
    float mask = smoothstep(crest + 0.012, crest - 0.012, h);
    float depth = clamp((crest - h) * 5.0, 0.0, 1.0);
    vec3 stone = mix(vec3(0.010, 0.085, 0.170), vec3(0.004, 0.026, 0.065), (fi + 1.0) / 3.0);
    vec3 cell = d * (62.0 - 12.0 * fi);
    float polyp = smoothstep(0.66, 0.86, noise(cell)) * (1.0 - depth);
    vec3 hue = 0.5 + 0.5 * cos(6.28318 * (noise(d * 5.0 + fi * 3.0) * 1.5 + vec3(0.92, 0.55, 0.42)));
    col = mix(col, stone + hue * polyp * vec3(0.75, 0.38, 0.62), mask);
  }
  return col;
}

float bank(vec2 p, float seed) {
  // Rounded tops with creases between them: cumulus from above, not waves.
  float puff = 0.0;
  float amp = 0.5;
  vec3 q = vec3(p + 0.6 * vec2(noise(vec3(p * 0.7, seed + 6.0)), noise(vec3(p * 0.7 + 9.0, seed + 6.0))), seed);
  for (int i = 0; i < 6; i++) {
    puff += amp * abs(2.0 * noise(q) - 1.0);
    q = q * 2.07 + vec3(7.3, 3.1, 1.7);
    amp *= 0.52;
  }
  return 1.0 - puff * 1.25;
}
// Late sun over a sea of cloud, with rose-lit cumulus above.
vec3 kingdom(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 sun = normalize(vec3(0.60, 0.20, 0.66));
  float toSun = max(dot(d, sun), 0.0);
  vec3 col = mix(vec3(0.98, 0.78, 0.66), vec3(0.40, 0.62, 0.90), smoothstep(0.0, 0.42, up));
  col = mix(col, vec3(0.16, 0.34, 0.72), smoothstep(0.35, 1.0, up));
  col += vec3(1.0, 0.62, 0.30) * pow(toSun, 6.0) * 0.34 + vec3(1.0, 0.92, 0.72) * pow(toSun, 420.0) * 1.6;
  // Billows are lit by comparing the cloud here with the cloud a little toward the sun.
  vec3 q = d * vec3(2.3, 4.4, 2.3) + vec3(2.0, 0.0, 9.0);
  float high = fbm(q) * 0.75 + fbm(q * 2.6 + 4.0) * 0.3;
  float ahead = fbm(q + sun * 0.22) * 0.75 + fbm((q + sun * 0.22) * 2.6 + 4.0) * 0.3;
  float cover = smoothstep(0.52, 0.68, high) * smoothstep(0.02, 0.22, d.y) * (1.0 - 0.5 * smoothstep(0.6, 1.0, d.y));
  float light = clamp(0.5 + (high - ahead) * 5.0, 0.0, 1.0);
  col = mix(col, mix(vec3(0.66, 0.50, 0.68), vec3(1.0, 0.82, 0.72), light), cover * 0.92);
  // The sea of cloud, seen as a plain far below, fading into the haze at its edge.
  if (d.y < 0.03) {
    float down = max(-d.y, 0.0) + 0.10;
    vec2 p = d.xz / down * 1.5;
    vec2 toward = normalize(sun.xz) * 0.16;
    float sea = bank(p, 1.0);
    float lit = clamp(0.30 + 0.55 * sea + (sea - bank(p + toward, 1.0)) * 0.9, 0.0, 1.0);
    vec3 cloud = mix(vec3(0.60, 0.52, 0.72), vec3(1.0, 0.90, 0.84), lit);
    cloud = mix(vec3(0.42, 0.50, 0.76), cloud, smoothstep(0.30, 0.62, sea));
    float haze = smoothstep(-0.20, 0.03, d.y);
    cloud = mix(cloud, vec3(0.99, 0.82, 0.74), haze * 0.85);
    col = mix(col, cloud, smoothstep(0.03, -0.02, d.y));
  }
  return col;
}

// Five colours in a loop: night blue, teal, cream, orange, crimson.
vec3 trip(float t) {
  t = fract(t) * 5.0;
  vec3 a = vec3(0.07, 0.13, 0.42), b = vec3(0.08, 0.46, 0.54), c = vec3(0.99, 0.86, 0.58), e = vec3(0.96, 0.46, 0.10), g = vec3(0.68, 0.10, 0.28);
  float f = smoothstep(0.15, 0.85, fract(t));
  if (t < 1.0) return mix(a, b, f);
  if (t < 2.0) return mix(b, c, f);
  if (t < 3.0) return mix(c, e, f);
  if (t < 4.0) return mix(e, g, f);
  return mix(g, a, f);
}
// The nearest of a scatter of balls: x is how far from its middle (0..1 of its size), y its own number.
vec2 balls(vec3 p) {
  vec3 cell = floor(p);
  vec2 best = vec2(9.0, 0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = cell + vec3(float(x), float(y), float(z));
    float id = hash(c + 3.7);
    vec3 at = c + 0.25 + 0.5 * vec3(id, hash(c + 11.3), hash(c + 27.9));
    float r = length(p - at) / (0.24 + 0.36 * id);
    if (r < best.x) best = vec2(r, id);
  }
  return best;
}
// One ring's own colour, bright along its inner edge and dark where the next one covers it.
vec3 ringed(float ring, float inside, float away, float warp, float behind) {
  vec3 gold = mix(vec3(1.0, 0.90, 0.60), vec3(0.93, 0.45, 0.10), 0.5 + 0.5 * sin(ring * 2.6));
  vec3 col = mix(gold, trip(ring * 0.23 + warp * 0.5 + behind * 0.42 + 0.35), smoothstep(0.16, 0.62, away));
  col = mix(col, mix(vec3(0.24, 0.40, 0.95), vec3(0.56, 0.20, 0.72), 0.5 + 0.5 * sin(ring * 2.6)), behind * smoothstep(0.62, 0.16, away));
  return col * mix(1.16, 0.34, pow(clamp((inside - 0.15) / 1.1, 0.0, 1.0), 0.8));
}
// Scalloped rings opening round a low sun, a cooler set of the same behind,
// and a plain of islands with a river of light between them. The rings are
// wide and softly shaded on purpose: fine hard stripes are hard on the eyes.
vec3 psychedelia(vec3 d) {
  vec3 m = vec3(d.x, d.y, abs(d.z));
  float behind = smoothstep(0.35, -0.45, d.z);
  vec3 axis = normalize(vec3(0.0, 0.42, 1.0));
  float away = acos(clamp(dot(m, axis), -1.0, 1.0));
  vec3 upward = normalize(vec3(0.0, 1.0, 0.0) - axis * axis.y);
  float turn = atan(m.x, dot(m, upward));
  float warp = fbm(d * 2.1 + 6.0) - 0.48;
  float fine = fbm(d * 9.0 + 2.0);
  float s = log(away + 0.20) * 5.4 + 11.0 + warp * 3.4 * smoothstep(0.25, 1.3, away) + (fine - 0.48) * 0.35;
  float ring = floor(s);
  float lobes = 15.0 + 2.0 * mod(ring, 4.0);
  float edge = 0.02 + 0.28 * (1.0 - pow(abs(sin(turn * lobes * 0.5 + ring * 1.7)), 0.7));
  float inside = s - ring;
  // One dot of the panorama wide, so the scallops have no jagged edge.
  float soft = 0.020 / (away + 0.20);
  vec3 col = mix(ringed(ring - 1.0, inside + 1.0, away, warp, behind), ringed(ring, inside, away, warp, behind), smoothstep(edge - soft, edge + soft, inside));
  // Every ring is heaped up of puffs, brightest along the edge that faces its light.
  vec2 puff = balls(d * 15.0 + warp * 2.0);
  float heap = 1.12 - 0.42 * min(puff.x * puff.x, 1.0);
  col *= mix(1.0, heap, smoothstep(0.12, 0.5, away)) * (0.76 + 0.5 * fine);
  // Balls with rings of their own, big and small, thicker away from the sun.
  float crowd = smoothstep(0.42, 0.95, away);
  vec2 big = balls(d * 4.3 + 1.5);
  vec2 small = balls(d * 10.0 + 7.0);
  float bigMask = smoothstep(1.0, 0.93, big.x) * step(0.42, big.y) * crowd;
  float smallMask = smoothstep(1.0, 0.88, small.x) * step(0.62, small.y) * smoothstep(0.3, 0.7, away);
  col = mix(col, trip(small.y * 7.0 + small.x * 0.35) * (1.15 - 0.75 * small.x * small.x), smallMask);
  col = mix(col, trip(big.y * 5.0 + (floor(big.x * 4.0) + smoothstep(0.86, 1.0, fract(big.x * 4.0))) * 0.21 + big.x * 0.4 + behind * 0.3) * (1.2 - 0.85 * big.x * big.x), bigMask);
  float near = 1.0 - behind;
  col += near * (vec3(1.0, 0.86, 0.52) * exp(-away * away * 70.0) * 1.1 + vec3(0.9, 0.52, 0.16) * exp(-away * 4.5) * 0.42);
  col += behind * vec3(0.45, 0.40, 0.55) * exp(-away * away * 40.0) * 0.8;
  if (d.y < 0.02) {
    float down = max(-d.y, 0.0) + 0.012;
    vec2 p = d.xz / down;
    float far = smoothstep(0.03, 0.20, -d.y);
    float land = fbm(vec3(p * 1.15, 4.0)) + 0.35 * (fbm(vec3(p * 4.0, 9.0)) - 0.48);
    float isle = smoothstep(0.45, 0.50, land);
    float rim = smoothstep(0.43, 0.475, land) * (1.0 - smoothstep(0.475, 0.55, land));
    vec3 moss = trip(0.44 + 0.34 * fbm(vec3(p * 0.8, 15.0)) + 0.12 * land + behind * 0.2) * (0.40 + 0.75 * fbm(vec3(p * 7.0, 1.0)));
    vec3 deep = mix(vec3(0.015, 0.07, 0.12), vec3(0.03, 0.26, 0.28), fbm(vec3(p * 2.2, 22.0)));
    vec3 ground = mix(deep, moss, isle) + vec3(0.95, 0.52, 0.16) * rim * 0.42;
    float bend = 0.34 * sin(p.y * 1.15) + 0.16 * sin(p.y * 2.9 + 1.0);
    float off = abs(p.x - bend) / (0.30 + 0.10 * sin(p.y * 1.9));
    float swirl = fbm(vec3(p * 2.6 + 1.5 * vec2(noise(vec3(p * 2.0, 2.0)), noise(vec3(p * 2.0, 6.0))), 3.0));
    vec3 water = mix(vec3(0.03, 0.34, 0.36), vec3(0.62, 0.95, 0.72), smoothstep(0.42, 0.66, swirl));
    water += vec3(1.0, 0.86, 0.50) * exp(-off * off * 9.0) * 0.7;
    ground = mix(ground, water, smoothstep(1.05, 0.72, off));
    vec3 haze = mix(vec3(0.36, 0.20, 0.42), vec3(1.0, 0.68, 0.28), pow(max(d.z, 0.0), 2.0));
    haze = mix(haze, vec3(0.20, 0.22, 0.52), behind);
    ground = mix(haze, ground, 0.12 + 0.88 * far);
    col = mix(col, ground, smoothstep(0.02, -0.012, d.y));
  }
  float level = exp(-abs(d.y) * 16.0) * pow(max(d.z, 0.0), 4.0);
  col += vec3(1.0, 0.72, 0.32) * level * 0.55;
  return col;
}

// A misted forest at night: trunk behind trunk, teal light between them, and
// hills whose crests are alight with small orange and blue fungus.
vec3 luminous(vec3 d) {
  float h = d.y;
  vec3 r = normalize(vec3(d.x, 0.0, d.z) + 1e-5);
  float ahead = 0.5 + 0.5 * r.z;
  float glow = exp(-pow((h - 0.12) * 2.1, 2.0)) * (0.30 + 0.70 * ahead * ahead);
  vec3 col = mix(vec3(0.010, 0.035, 0.095), vec3(0.10, 0.52, 0.56), glow);
  float compass = atan(d.z, d.x) / (2.0 * PI) + 0.5;
  col *= 0.86 + 0.28 * noise(vec3(r.xz * 13.0, 2.0));
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float count = i == 0 ? 54.0 : i == 1 ? 34.0 : i == 2 ? 21.0 : 13.0;
    float u = compass * count;
    float cell = floor(u);
    float id = hash(vec3(cell, fi * 7.0, 3.0));
    float lean = (noise(vec3(h * 2.4, cell * 3.1, fi)) - 0.5) * 0.16;
    float middle = 0.32 + 0.36 * hash(vec3(cell, fi, 9.0)) + lean;
    float width = (0.055 + 0.085 * id) * (1.0 + 0.9 * exp(-max(h + 0.12, 0.0) * 9.0));
    float side = (fract(u) - middle) / width;
    float trunk = smoothstep(1.0, 0.86, abs(side)) * step(0.22, id);
    vec3 bark = mix(col, vec3(0.006, 0.030, 0.085), 0.42 + 0.17 * fi);
    bark *= 0.75 + 0.5 * noise(vec3(fract(u) * 26.0, h * 5.0, cell));
    // Light from the mist wraps one side; pale specks climb the bark.
    bark += vec3(0.04, 0.26, 0.34) * smoothstep(0.35, 1.0, side) * (0.35 + 0.2 * fi) * (0.4 + glow);
    float speck = smoothstep(0.80, 0.93, noise(vec3(r.xz * (150.0 - 25.0 * fi), h * (90.0 - 12.0 * fi))));
    bark += vec3(0.16, 0.62, 0.95) * speck * smoothstep(0.75, 0.1, h) * 0.55;
    col = mix(col, bark, trunk);
  }
  // Leaves close overhead, with small lights hung in them.
  float leaf = fbm(d * 5.5 + 3.0);
  float roof = smoothstep(0.36, 0.86, h + 0.9 * (leaf - 0.48));
  vec3 leaves = mix(vec3(0.004, 0.020, 0.055), vec3(0.020, 0.115, 0.175), smoothstep(0.42, 0.66, fbm(d * 15.0)));
  col = mix(col, leaves, roof * 0.95);
  vec2 lamp = balls(d * 17.0);
  col += mix(vec3(0.15, 0.60, 1.0), vec3(0.70, 0.35, 1.0), step(0.86, lamp.y)) * step(0.70, lamp.y) * exp(-lamp.x * lamp.x * 9.0) * smoothstep(0.30, 0.55, h) * 0.8;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float crest = 0.015 - 0.165 * fi - 0.04 * fi * fi + 0.26 * (fbm(r * (2.6 + 0.7 * fi) + fi * 13.0) - 0.47) + 0.012 * noise(r * 40.0 + fi);
    float mask = smoothstep(crest + 0.008, crest - 0.008, h);
    float below = max(crest - h, 0.0);
    vec3 earth = mix(vec3(0.035, 0.200, 0.260), vec3(0.010, 0.062, 0.120), (fi + 1.0) / 3.0);
    earth *= 0.65 + 0.7 * fbm(d * vec3(12.0, 24.0, 12.0) + fi);
    float patch_ = smoothstep(0.50, 0.68, noise(r * 5.0 + fi * 4.3));
    float cool = smoothstep(0.52, 0.66, noise(r * 4.0 + fi * 9.1 + 30.0));
    vec3 kind = mix(vec3(1.0, 0.44, 0.12), vec3(0.16, 0.66, 1.0), cool);
    float along = exp(-below * (30.0 - 4.0 * fi));
    vec2 cap = balls(vec3(d.x, d.y * 1.4, d.z) * (46.0 - 8.0 * fi));
    float caps = smoothstep(1.0, 0.2, cap.x) * step(0.35, cap.y);
    earth += kind * patch_ * (along * (0.42 + 1.1 * caps) + exp(-below * 9.0) * 0.12);
    // Loose lights scattered down the slope.
    float stray = smoothstep(0.7, 0.0, cap.x) * step(0.90, cap.y);
    earth += mix(vec3(0.20, 0.85, 0.95), vec3(1.0, 0.62, 0.22), step(0.95, cap.y)) * stray * 0.65;
    col = mix(col, earth, mask);
  }
  // A path of pale light winding away between the hills.
  if (h < -0.10) {
    vec2 p = d.xz / -h;
    float bend = 0.55 * sin(p.y * 0.75 + 0.4);
    float off = abs(p.x - bend) / 0.36;
    float steps = 0.55 + 0.45 * smoothstep(0.25, 0.6, noise(vec3(p.x * 1.4, p.y * 6.0, 3.0)));
    float path = smoothstep(1.0, 0.55, off) * smoothstep(-0.10, -0.24, h) * smoothstep(-0.2, 0.5, p.y);
    col = mix(col, vec3(0.05, 0.30, 0.37) * steps, path * 0.7);
  }
  return col;
}

// Nothing at all, between a floor and a ceiling that each hold one pool of
// violet light with a blue far edge. Fainter pools stand to either side
// behind, so that turning round never loses which way is up.
vec3 pool(vec2 p, vec2 at, float grain) {
  vec2 q = p - at;
  vec2 along = normalize(at);
  float out_ = dot(q, along);
  float across = dot(q, vec2(-along.y, along.x));
  float violet = exp(-(across * across * 0.16 + out_ * out_ * (out_ > 0.0 ? 0.20 : 0.55)));
  float blue = exp(-(across * across * 0.10 + (out_ - 2.6) * (out_ - 2.6) * 0.16));
  return vec3(0.29, 0.030, 0.42) * violet * grain + vec3(0.02, 0.05, 0.42) * blue * (0.5 + 0.5 * grain);
}
vec3 nothing(vec3 d) {
  vec3 col = vec3(0.004, 0.003, 0.012);
  float high = abs(d.y);
  float across = d.x / 0.42;
  col += vec3(0.010, 0.012, 0.075) * exp(-across * across) * smoothstep(0.0, 0.7, d.z);
  if (high > 0.02) {
    vec2 p = d.xz / high;
    float close = smoothstep(0.05, 0.30, high);
    float rough = mix(1.0, 0.45 + 1.15 * fbm(vec3(p * 7.0, step(0.0, d.y) * 9.0)), close);
    vec3 lit = pool(p, vec2(0.0, 2.3), rough) + 0.42 * pool(p, vec2(2.6, -1.7), rough) + 0.42 * pool(p, vec2(-2.6, -1.7), rough);
    // Straight below and above there is a last trace of light on the surface.
    lit += vec3(0.030, 0.008, 0.070) * exp(-dot(p, p) * 0.35) * rough;
    col += lit * smoothstep(0.02, 0.16, high) * (d.y < 0.0 ? 1.0 : 0.55);
  }
  return col;
}

void main(void) {
  float lat = (vUV.y - 0.5) * PI;
  float lon = vUV.x * 2.0 * PI;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  vec3 col = environmentKind < 0.5 ? cosmic(d) : environmentKind < 1.5 ? oceanic(d) : environmentKind < 2.5 ? kingdom(d)
    : environmentKind < 3.5 ? psychedelia(d) : environmentKind < 4.5 ? luminous(d) : nothing(d);
  // A little grain hides banding in the dark gradients.
  col += (hash(d * 911.0) - 0.5) / 160.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`
