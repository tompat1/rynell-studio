// Styles: a photo as an ink drawing, a screen print, halftone dots and so on. Drawn by the graphics
// chip (WebGL) on this device, in three steps:
//   1. a small copy is painted flat, like brush strokes that stop at edges (Kuwahara filter);
//   2. lines are found in the small copy, as a soft number that is only made sharp in the last step,
//      so they stay crisp in a big picture;
//   3. at full size, each style mixes those with its own colours, dots, glow and grain.
// 'twotone' is not called 'duotone', because that is one of the looks in effects.js.
export const STYLES = {
  posterize: 'Posterize', ink: 'Ink', cel: 'Cel Shade', twotone: 'Duotone',
  scanline: 'Scanline', screen: 'Screen Print', sepia: 'Sepia', halftone: 'Halftone'
};
// What they were called until December 2026, for project files from before that.
const BEFORE = {
  game: 'posterize', manga: 'ink', anime: 'cel', cyber: 'twotone',
  eighties: 'scanline', sixties: 'screen', soul: 'sepia', comic: 'halftone'
};
export const renamed = (look) => (BEFORE[look?.id] ? { ...look, id: BEFORE[look.id] } : look ?? null);
const NUMBER = Object.fromEntries(Object.keys(STYLES).map((id, i) => [id, i]));
const SMALL = 1400; // longest side of the copy that is painted flat

const VERTEX = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0, 1); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv; out vec4 result;
uniform sampler2D photo, flatOne, lines;
uniform vec2 size;
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }`;

// Of the four squares around a pixel, takes the average of the calmest ones.
const FLAT = `${HEAD}
void main() {
  const int R = 5;
  vec3 sum = vec3(0); float weights = 0.;
  for (int q = 0; q < 4; q++) {
    vec2 dir = vec2(q % 2 == 0 ? -1. : 1., q < 2 ? -1. : 1.);
    vec3 mean = vec3(0), square = vec3(0); float n = 1e-4;
    for (int y = 0; y <= R; y++) for (int x = 0; x <= R; x++) {
      vec4 c = texture(photo, uv + vec2(x, y) * dir / size);
      mean += c.rgb * c.a; square += c.rgb * c.rgb * c.a; n += c.a;
    }
    mean /= n; square = abs(square / n - mean * mean);
    float w = 1. / (1e-4 + pow(dot(square, vec3(1)) * 40., 3.));
    sum += mean * w; weights += w;
  }
  result = vec4(sum / weights, texture(photo, uv).a);
}`;

// How much darker a spot is than what is around it: an ink line where that is a lot.
const LINES = `${HEAD}
void main() {
  float thin = 0., wide = 0., a = 0., b = 0.;
  // Half painted, half photo: the painted copy alone has small steps along its edges.
  float here = luma(mix(texture(photo, uv).rgb, texture(flatOne, uv).rgb, .5));
  for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++) {
    vec2 o = uv + vec2(x, y) / size;
    vec4 c = mix(texture(photo, o), texture(flatOne, o), .5);
    float d = float(x * x + y * y), l = mix(here, luma(c.rgb), c.a);
    float g = exp(-d / 2.4), h = exp(-d / 11.);
    thin += l * g; a += g; wide += l * h; b += h;
  }
  result = vec4(clamp(.5 + (wide / b - thin / a) * 5., 0., 1.), 0, 0, 1);
}`;

const LAST = `${HEAD}
uniform int style; uniform float unit, strength, dark, light, bend;
/** How light a spot is for this photo: 0 is its darkest part, 1 its lightest. */
float level(float v) { return pow(clamp((v - dark) / (light - dark), 0., 1.), bend); }
float noise(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 vivid(vec3 c, float k) { return max(mix(vec3(luma(c)), c, k), 0.); }
vec3 curve(vec3 c, float k) { return mix(c, c * c * (3. - 2. * c), k); }
vec3 screen(vec3 a, vec3 b) { return 1. - (1. - a) * (1. - b); }
vec3 soft(vec3 a, vec3 b) { return mix(2. * a * b + a * a * (1. - 2. * b), sqrt(max(a, 0.)) * (2. * b - 1.) + 2. * a * (1. - b), step(.5, b)); }
/** Flat steps with a narrow, soft edge. */
float steps(float v, float n, float edge) { float s = v * n, f = fract(s); return (floor(s) + smoothstep(.5 - edge, .5 + edge, f)) / n; }
vec3 cel(vec3 c, float n, float edge) { float l = max(luma(c), 1e-3); return c * steps(l, n, edge) / l; }
/** Distance to the middle of the nearest dot, 0 to about 1. */
float dots(vec2 p, float cell, float angle) {
  float s = sin(angle), c = cos(angle);
  return length(fract(mat2(c, -s, s, c) * p / cell) - .5) * 1.4142;
}
float dotted(vec2 p, float cell, float angle, float dark) {
  float aa = 1.2 / cell;
  dark = clamp(dark, 0., 1.);                   // the dots cover that part of the paper, and all of it at 1
  return smoothstep(-aa, aa, sqrt(dark) * mix(.80, 1.04, smoothstep(.6, 1., dark)) - dots(p, cell, angle)) * step(.015, dark);
}
/** Pen strokes next to each other, wider where it is darker. */
float hatched(vec2 p, float cell, float angle, float dark) {
  float d = abs(fract(dot(p, vec2(cos(angle), sin(angle))) / cell) - .5) * 2., aa = 1.6 / cell;
  return smoothstep(-aa, aa, clamp(dark, 0., 1.) - d) * step(.02, dark);
}
vec3 ramp(float t, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e) {
  t = clamp(t, 0., 1.) * 4.;
  return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : t < 3. ? mix(c, d, t - 2.) : mix(d, e, t - 3.);
}
void main() {
  vec4 full = texture(photo, uv);
  vec2 at = vec2(uv.x, 1. - uv.y) * size;      // in pixels from the top left
  vec2 q = at / unit;                           // the same for every size of the picture
  vec3 src = full.rgb, flat_ = texture(flatOne, uv).rgb;
  vec3 glow = (textureLod(flatOne, uv, 4.).rgb + textureLod(flatOne, uv, 5.5).rgb) * .5;
  float line = texture(lines, uv).r;
  float ink = smoothstep(.56, .64, line), fine = smoothstep(.58, .74, line);
  float l = luma(flat_), grain = noise(floor(q * .9)) - .5;
  float down = 1. - uv.y, edge = length((uv - .5) * vec2(1.05, 1.));
  vec3 c = src;

  if (style == 0) {          // posterize: a few flat steps of each colour
    vec3 b = curve(clamp(vivid(flat_ * mix(1., level(l) / max(l, .02), .5), 1.2), 0., 1.), .35);
    c = vec3(steps(b.r, 4., .05), steps(b.g, 4., .05), steps(b.b, 4., .05));
  } else if (style == 1) {   // ink: black lines and pen strokes on paper
    float t = level(mix(l, luma(src), .15));
    float once = hatched(q, 6.5, .785, (1. - smoothstep(.24, .62, t)) * .55);
    float twice = hatched(q, 6.5, -.60, (1. - smoothstep(.16, .36, t)) * .55);
    float black = 1. - smoothstep(.13, .17, t);
    c = mix(vec3(.98, .97, .94), vec3(.05, .05, .07), max(max(once, twice), max(black, ink)));
  } else if (style == 2) {   // cel shade: clean flat colours, blue shadows, light that spills over
    c = vivid(pow(flat_, vec3(.80)), 1.5);
    c = mix(c, cel(c, 5., .08), .92);
    c = mix(c, c * vec3(.72, .78, 1.18) + vec3(.02, .02, .07), 1. - smoothstep(.12, .52, l));
    c = screen(c, pow(glow, vec3(2.4)) * vec3(.55, .48, .42));
    c = mix(c, c * vec3(.22, .14, .24), fine * .95);
  } else if (style == 3) {   // duotone: one ink for the dark, one for the light
    float t = curve(vec3(level(luma(mix(src, flat_, .25)))), .5).r;
    c = mix(vec3(.21, .03, .47), vec3(.45, 1., .86), t);
  } else if (style == 4) {   // scanline: an old screen, with lines, glow and colours that don't quite meet
    float s = 3.5 * unit / size.x, wob = (noise(vec2(floor(q.y / 5.), 7.)) - .5) * 1.4 * unit / size.x;
    vec2 o = uv + vec2(wob, 0);
    vec3 b = curve(vec3(texture(photo, o + vec2(s, 0)).r, texture(photo, o).g, texture(photo, o - vec2(s, 0)).b), .5);
    c = mix(vivid(b, 1.3), ramp(level(luma(b)), vec3(.05, .03, .20), vec3(.36, .08, .52), vec3(.88, .26, .56), vec3(1., .64, .48), vec3(1., .95, .80)), .22);
    c = screen(c, pow(glow, vec3(2.)) * vec3(.50, .42, .60) * .7);
    c *= mix(.42, 1.12, smoothstep(.15, .75, abs(fract(q.y / 5.) - .5) * 2.));
    c *= 1. - smoothstep(.45, .85, edge) * .55;
    c += grain * .05;
  } else if (style == 5) {   // screen print: five flat inks on paper, the dark one printed a little off
    float t = level(l), w = .012;
    c = vec3(.19, .04, .30);
    c = mix(c, vec3(.10, .42, .52), smoothstep(.20 - w, .20 + w, t));
    c = mix(c, vec3(.86, .12, .42), smoothstep(.36 - w, .36 + w, t));
    c = mix(c, vec3(1., .47, .13), smoothstep(.53 - w, .53 + w, t));
    c = mix(c, vec3(1., .84, .28), smoothstep(.68 - w, .68 + w, t));
    c = mix(c, vec3(.99, .95, .84), smoothstep(.84 - w, .84 + w, t));
    float off = smoothstep(.56, .64, texture(lines, uv + vec2(-2.5, 2.) * unit / size).r);
    c = mix(c, c * vec3(.22, .08, .34), off * .9);
    c += grain * .06;
  } else if (style == 6) {   // sepia: an old brown print
    float t = level(luma(mix(src, flat_, .15)));
    c = ramp(t, vec3(.13, .07, .04), vec3(.36, .22, .13), vec3(.62, .44, .28), vec3(.84, .69, .49), vec3(.98, .92, .79));
    c *= 1. - smoothstep(.42, .85, edge) * .45;
    c += grain * .07;
  } else {                   // halftone: dots of four inks on paper, like a printed page
    vec3 own = mix(flat_, src, .5);
    vec3 b = pow(clamp(vivid(own * mix(1., level(luma(own)) / max(luma(own), .02), .5), 1.25), 0., 1.), vec3(.80));
    vec3 inks = 1. - b;
    float k = min(inks.r, min(inks.g, inks.b)) * .85;
    inks = clamp((inks - k) / (1. - k), 0., 1.);
    c = vec3(1., .98, .92);
    c = mix(c, c * vec3(.08, .68, .92), dotted(q, 7.5, .26, inks.r));
    c = mix(c, c * vec3(.92, .10, .50), dotted(q, 7.5, 1.31, inks.g));
    c = mix(c, c * vec3(1., .88, .08), dotted(q, 7.5, 0., inks.b));
    c = mix(c, vec3(.08, .07, .11), dotted(q, 7.5, .785, k));
  }
  result = vec4(mix(src, clamp(c, 0., 1.), strength), full.a);
}`;

/** The darkest and lightest parts of a picture, and what puts its middle in the middle. */
function levels(image) {
  const c = new OffscreenCanvas(64, 64).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 0, 64, 64);
  const { data } = c.getImageData(0, 0, 64, 64);
  const all = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) all.push((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255);
  if (all.length < 20) return { dark: 0, light: 1, bend: 1 };
  all.sort((a, b) => a - b);
  const at = (part) => all[Math.floor(part * (all.length - 1))];
  const dark = Math.min(at(0.02), 0.25);
  const light = Math.max(at(0.98), dark + 0.4, 0.6);
  const middle = Math.min(0.9, Math.max(0.05, (at(0.5) - dark) / (light - dark)));
  return { dark, light, bend: Math.min(1.3, Math.max(0.6, Math.log(0.45) / Math.log(middle))) };
}

let kit = null; // the WebGL context with everything in it

function setUp() {
  const canvas = new OffscreenCanvas(1, 1);
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const shader = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    return s;
  };
  const program = (text) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, text));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`styles: ${gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(' ')}`);
    return p;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  return { canvas, gl, flat: program(FLAT), lines: program(LINES), last: program(LAST), max: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS)) };
}
function ready() {
  if (kit?.gl.isContextLost()) kit = null; // the graphics chip was busy or restarted: start over
  kit ??= setUp();
  return kit;
}
export const canStyle = () => Boolean(ready());

/**
 * A canvas (or bitmap) in a style, as a new canvas of the same size. `strength`: 0 to 100.
 * `unit`: how many of its pixels make up a thousandth of the whole picture's short side, so dots and
 * lines are as big in a preview, a cut-out and the saved picture.
 */
export function stylize(image, { id, strength = 100 }, unit) {
  const { width: w, height: h } = image;
  const out = new OffscreenCanvas(w, h);
  const g = out.getContext('2d');
  const k = ready();
  if (!k) { g.drawImage(image, 0, 0); return out; }
  const { gl, canvas } = k;
  const fit = Math.min(1, k.max / Math.max(w, h));
  const [W, H] = [Math.max(1, Math.round(w * fit)), Math.max(1, Math.round(h * fit))];
  const s = Math.min(1, SMALL / Math.max(w, h));
  const [sw, sh] = [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
  const scaled = (tw, th) => {
    if (tw === w && th === h) return image;
    const c = new OffscreenCanvas(tw, th).getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, 0, 0, tw, th);
    return c.canvas;
  };
  const textures = [];
  const texture = (slot, source, tw, th) => {
    const t = gl.createTexture();
    textures.push(t);
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    return t;
  };
  const run = (program, into, tw, th, from, more = {}) => {
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    gl.viewport(0, 0, tw, th);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), tw, th);
    for (const [name, slot] of Object.entries(from)) gl.uniform1i(gl.getUniformLocation(program, name), slot);
    for (const [name, v] of Object.entries(more)) gl[name === 'style' ? 'uniform1i' : 'uniform1f'](gl.getUniformLocation(program, name), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const buffer = gl.createFramebuffer();
  const into = (t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return buffer;
  };
  const little = scaled(sw, sh);
  texture(0, little);
  const flat = texture(1, null, sw, sh);
  const lines = texture(2, null, sw, sh);
  run(k.flat, into(flat), sw, sh, { photo: 0 });
  run(k.lines, into(lines), sw, sh, { photo: 0, flatOne: 1 });
  gl.activeTexture(gl.TEXTURE1);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (W !== sw || H !== sh) texture(0, scaled(W, H));
  if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
  run(k.last, null, W, H, { photo: 0, flatOne: 1, lines: 2 }, { style: NUMBER[id], unit: unit * fit, strength: strength / 100, ...levels(little) });
  g.drawImage(canvas, 0, 0, w, h);
  for (const t of textures) gl.deleteTexture(t);
  gl.deleteFramebuffer(buffer);
  if (W * H > 4e6) Object.assign(canvas, { width: 1, height: 1 }); // a big one takes a lot of memory
  return out;
}
