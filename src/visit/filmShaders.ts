import type { FilmStudy } from '../exhibits/types';

// The camera stays in the video element. This pass only changes the projection.
// Each study compiles separately so ordinary clips never run the other filters.
export const projectionVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const projectionFragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 uv;
out vec4 outputColour;
uniform sampler2DArray film;
uniform vec2 pixel;
uniform float clockTime;
// Ordered from the newest to the oldest sample, with its texture layer and age in seconds.
uniform vec2 history[16];

float luma(vec3 rgb) { return dot(rgb, vec3(0.2126, 0.7152, 0.0722)); }
vec3 sampleFilm(vec2 p, int i) { return texture(film, vec3(p, history[i].x)).rgb; }
vec3 now(vec2 p) { return sampleFilm(p, 0); }
float grain(vec2 p) {
  vec3 s = fract(vec3(p.xyx) * vec3(0.1271,0.1633,0.1193));
  s += dot(s, s.yzx + 19.19);
  return fract((s.x + s.y) * s.z) - 0.5;
}
vec3 expose(float seconds) {
  for (int i = 1; i < 16; i++) {
    if (history[i].y >= seconds) {
      float w = (seconds - history[i-1].y) / max(0.0001, history[i].y - history[i-1].y);
      return mix(sampleFilm(uv, i-1), sampleFilm(uv, i), w);
    }
  }
  return sampleFilm(uv, 15);
}
vec3 project(vec3 source);
void main() { outputColour = vec4(project(now(uv)), 1.0); }
`;

const studies: Record<FilmStudy, string> = {
  'step-print': `
vec3 project(vec3 c) {
  // Expose in approximately linear light. The player holds the result for one twelfth of a second.
  vec3 b = expose(0.0417), a = expose(0.0833);
  vec3 e = sqrt(0.46*c*c + 0.34*b*b + 0.20*a*a);
  float level = luma(e);
  vec3 dye = mix(vec3(-0.034,0.014,0.029), vec3(0.067,0.022,-0.05), smoothstep(0.13,0.8,level));
  return (e - 0.28)*1.1 + 0.28 + dye + 0.043*grain(gl_FragCoord.xy + floor(clockTime*12.0));
}`,
  trichrome: `
vec3 project(vec3 c) {
  // Pure time separation. A still subject has no displaced colour fringe.
  return vec3(c.r, expose(0.057).g, expose(0.114).b);
}`,
  'slit-scan': `
vec3 project(vec3 c) {
  // Concentrate the sweep across the middle of the picture, where a subject typically passes.
  float row = uv.y + 0.085*sin(uv.x*13.0);
  float sweep = 0.14*uv.x + 0.86*smoothstep(0.395,0.705,row);
  return expose(0.48*sweep);
}`,
  'light-painting': `
vec3 project(vec3 c) {
  // A short, decaying virtual exposure. Dark moving subjects leave no silhouette.
  vec3 light = vec3(0.0);
  for (int i = 1; i < 16; i++) {
    vec3 older = sampleFilm(uv,i);
    // Diffuse pinpoints slightly across each exposure so a lamp can write a line.
    vec2 dx = vec2(5.0*pixel.x,0.0);
    vec3 spread = max(sampleFilm(uv+dx,i),sampleFilm(uv-dx,i));
    older = max(older,spread*smoothstep(0.72,1.0,luma(spread))*0.95);
    float peak = max(older.r, max(older.g,older.b));
    float intensity = smoothstep(0.57,0.96,0.58*peak+0.42*luma(older));
    light = max(light, older * intensity * exp(-history[i].y*vec3(1.6,2.7,4.6)));
  }
  float lit = smoothstep(0.12,0.94,luma(c));
  vec3 base = c * mix(vec3(0.39,0.57,0.75),vec3(1.0),lit);
  return max(base, light * vec3(1.12,1.0,0.86));
}`,
  anamorphic: `
float emitter(vec2 p, float level) {
  vec3 source = textureLod(film, vec3(p,0.0), level).rgb;
  return smoothstep(0.61 - 0.068*level, 0.99 - 0.05*level, luma(source));
}
vec3 project(vec3 c) {
  // Suppress broad bright skies. Concentrated sources draw thin blue streaks and a warm inner halo.
  float streak = 0.0;
  float halo = 0.0;
  for (int i=1; i<=16; i++) {
    float r = float(i)/16.0;
    vec2 dx = vec2(0.195*r*r,0.0);
    float level = 2.45*r;
    streak += (emitter(uv+dx,level) + emitter(uv-dx,level)) * (1.0-r*r);
    float theta = float(i)*2.39996;
    halo += emitter(uv + vec2(cos(theta),sin(theta))*pixel*(2.0 + 13.0*r), 2.0);
  }
  float darkness = 1.0 - smoothstep(0.14,0.79,luma(c));
  vec3 grade = (c-0.22)*1.13 + 0.22 + mix(vec3(0.04,0.004,-0.04),vec3(-0.025,0.009,0.064),darkness);
  vec3 flare = streak * vec3(0.009,0.044,0.097) + halo * vec3(0.031,0.010,0.004);
  return grade + darkness * (1.0-exp(-flare));
}`,
  'stencil-print': `
vec3 project(vec3 c) {
  float y = luma(c);
  float t = floor(clockTime * 12.0);
  vec2 slip = vec2(1.35 + grain(vec2(t,2.0)), -0.8 + grain(vec2(7.0,t))) * pixel;
  vec3 mask = 0.5*now(uv+slip) + 0.25*(now(uv+slip+pixel) + now(uv+slip-pixel));
  float warm = smoothstep(0.045,0.22,mask.r-mask.b);
  float rose = smoothstep(0.065,0.24,mask.r-mask.g*1.28);
  float jade = smoothstep(0.035,0.20,max(mask.g,mask.b)-mask.r);
  vec3 paper = mix(vec3(0.095,0.074,0.062),vec3(1.0,0.944,0.794),pow(y,0.81));
  vec3 dye = warm*mix(vec3(0.30,0.037,-0.26),vec3(0.40,-0.17,-0.13),rose);
  dye += jade*vec3(-0.14,0.126,0.083);
  return paper + dye*(0.16+3.6*y*(1.0-y)) + 0.052*grain(gl_FragCoord.xy+t);
}`,
  'ink-reel': `
vec3 project(vec3 c) {
  // Two Gaussian scales, sampled with paired bilinear taps. Negative lobes form the ink contour.
  float narrow = luma(c)*0.25;
  float wide = luma(c)*0.25;
  for (int i=0; i<8; i++) {
    float angle = float(i)*0.785398;
    float w = (i%2 == 0 ? 0.125 : 0.0625);
    vec2 delta = vec2(cos(angle),sin(angle))*pixel*(i%2 == 0 ? 1.0 : 1.4142);
    narrow += luma(now(uv+delta*0.85))*w;
    wide += luma(now(uv+delta*3.10))*w;
  }
  float ink = smoothstep(0.003,0.057,wide-narrow + (0.25-narrow)*0.053);
  float wash = 0.48*smoothstep(0.07,0.135,wide) + 0.32*smoothstep(0.23,0.29,wide)
    + 0.20*smoothstep(0.45,0.54,wide);
  vec3 paper = mix(vec3(0.27,0.29,0.30), vec3(0.996,0.956,0.862),wash);
  float accent = smoothstep(0.18,0.46,c.r-c.b)*smoothstep(0.18,0.42,c.r-c.g);
  paper = mix(paper,vec3(0.81,0.24,0.115),accent*0.83);
  return mix(paper,vec3(0.054,0.061,0.071),ink) + 0.044*grain(gl_FragCoord.xy);
}`,
};

export const fragmentFor = (study: FilmStudy) => projectionFragment + studies[study];
