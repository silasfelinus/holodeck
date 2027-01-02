// Light for the Velvet Crypt, worked out once per corner: lamps with a cone and a soft edge, and how open the corner is to the room.
#include <math.h>
#include <stdlib.h>
static unsigned int next(unsigned int *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return *s; }
/* Whether anything stands between o and o + d * far. t: nine floats a triangle; box: six a group of eight triangles. */
static int shut(const float *o, const float *d, float far, const float *t, int n, const float *box) {
  float inv[3]; for (int k = 0; k < 3; k++) inv[k] = 1.f / (fabsf(d[k]) < 1e-7f ? 1e-7f : d[k]);
  for (int g = 0; g * 8 < n; g++) {
    const float *b = box + g * 6; float in = 0, out = far;
    for (int k = 0; k < 3; k++) { float a = (b[k] - o[k]) * inv[k], c = (b[k + 3] - o[k]) * inv[k]; in = fmaxf(in, fminf(a, c)); out = fminf(out, fmaxf(a, c)); }
    if (in > out) continue;
    for (int i = g * 8; i < n && i < g * 8 + 8; i++) {
      const float *a = t + i * 9; float e1[3], e2[3], p[3], s[3], q[3];
      for (int k = 0; k < 3; k++) { e1[k] = a[3 + k] - a[k]; e2[k] = a[6 + k] - a[k]; s[k] = o[k] - a[k]; }
      p[0] = d[1] * e2[2] - d[2] * e2[1]; p[1] = d[2] * e2[0] - d[0] * e2[2]; p[2] = d[0] * e2[1] - d[1] * e2[0];
      float det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (fabsf(det) < 1e-9f) continue; det = 1.f / det;
      float u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * det; if (u < 0 || u > 1) continue;
      q[0] = s[1] * e1[2] - s[2] * e1[1]; q[1] = s[2] * e1[0] - s[0] * e1[2]; q[2] = s[0] * e1[1] - s[1] * e1[0];
      float v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * det; if (v < 0 || u + v > 1) continue;
      float z = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * det; if (z > 1e-3f && z < far) return 1;
    }
  }
  return 0;
}
/* lamps: twelve floats each: place, color, way it points, cosine of its edge (-2 for a bare bulb), size, reach. out: three floats a corner. */
void light(const float *at, const float *up, int from, int to, const float *lamps, int count, const float *t, int n, const float *box, const float *sky, float *out) {
  for (int i = from; i < to; i++) {
    const float *nn = up + i * 3; float o[3], sum[3] = {0, 0, 0}; unsigned int seed = 2654435761u * (i + 1) | 1;
    for (int k = 0; k < 3; k++) o[k] = at[i * 3 + k] + nn[k] * .012f;
    int open = 0; const int rays = 48;
    for (int r = 0; r < rays; r++) {
      float a = next(&seed) / 4294967296.f * 6.2831853f, z = sqrtf(next(&seed) / 4294967296.f), w = sqrtf(1 - z * z), s[3], x[3] = {fabsf(nn[1]) > .9f, fabsf(nn[1]) <= .9f, 0}, c[3];
      s[0] = x[1] * nn[2] - x[2] * nn[1]; s[1] = x[2] * nn[0] - x[0] * nn[2]; s[2] = x[0] * nn[1] - x[1] * nn[0]; float l = sqrtf(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
      for (int k = 0; k < 3; k++) s[k] /= l;
      c[0] = nn[1] * s[2] - nn[2] * s[1]; c[1] = nn[2] * s[0] - nn[0] * s[2]; c[2] = nn[0] * s[1] - nn[1] * s[0];
      float d[3]; for (int k = 0; k < 3; k++) d[k] = nn[k] * z + (s[k] * cosf(a) + c[k] * sinf(a)) * w;
      open += !shut(o, d, 1.6f, t, n, box);
    }
    for (int k = 0; k < 3; k++) sum[k] = sky[k] * open / rays;
    for (int j = 0; j < count; j++) {
      const float *L = lamps + j * 12; int seen = 0; float got = 0;
      for (int r = 0; r < 6; r++) {
        float d[3], far = 0, face = 0, aim = 0;
        for (int k = 0; k < 3; k++) { d[k] = L[k] + (next(&seed) / 4294967296.f - .5f) * L[10] - o[k]; far += d[k] * d[k]; }
        far = sqrtf(far); for (int k = 0; k < 3; k++) { d[k] /= far; face += d[k] * nn[k]; aim -= d[k] * L[6 + k]; }
        if (face <= 0 || far > L[11] * 3) continue;
        float cone = L[9] < -1 ? 1 : fminf(1, fmaxf(0, (aim - L[9]) / (1 - L[9]) * 3)); if (cone <= 0) continue;
        if (shut(o, d, far - .12f, t, n, box)) continue;
        seen++; got += face * cone / (1 + far * far / (L[11] * L[11]) * 4);
      }
      if (seen) for (int k = 0; k < 3; k++) sum[k] += L[3 + k] * got / 6;
    }
    for (int k = 0; k < 3; k++) out[i * 3 + k] = sum[k];
  }
}
