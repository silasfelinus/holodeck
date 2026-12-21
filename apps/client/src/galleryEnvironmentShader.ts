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

void main(void) {
  float lat = (vUV.y - 0.5) * PI;
  float lon = vUV.x * 2.0 * PI;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  vec3 col = environmentKind < 0.5 ? cosmic(d) : environmentKind < 1.5 ? oceanic(d) : kingdom(d);
  // A little grain hides banding in the dark gradients.
  col += (hash(d * 911.0) - 0.5) / 160.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`
