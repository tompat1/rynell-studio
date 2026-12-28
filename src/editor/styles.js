// Styles: a photo redrawn as manga, a neon city, a 70s record sleeve and so on. Drawn by the graphics
// chip (WebGL) on this device, in three steps:
//   1. a small copy is painted flat, like brush strokes that stop at edges (Kuwahara filter);
//   2. lines are found in the small copy, as a soft number that is only made sharp in the last step,
//      so they stay crisp in a big picture;
//   3. at full size, each style mixes those with its own colours, dots, glow and grain.
export const STYLES = {
  game: 'Game cover', manga: 'Manga', anime: 'Anime', cyber: 'Cyberpunk',
  eighties: 'Retro 80s', sixties: '60s hippie', soul: '70s soul', comic: 'Pop comic'
};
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
  return smoothstep(-aa, aa, sqrt(clamp(dark, 0., 1.)) * 1.02 - dots(p, cell, angle));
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

  if (style == 0) {          // game cover: painted, warm light above cold shadows, heavy ink
    float t = level(l);
    c = mix(flat_, src, .15) * mix(1., t / max(l, .02), .45);
    c = cel(curve(vivid(c, 1.4), .5), 7., .22);
    vec3 sky = ramp(down * 1.05, vec3(1., .42, .55), vec3(1., .56, .36), vec3(.98, .44, .56), vec3(.44, .36, .78), vec3(.14, .52, .70));
    c = mix(c, soft(clamp(c, 0., 1.), sky), .8);
    c = mix(c, mix(c, sky, .5) * vec3(.75, .60, .95), (1. - smoothstep(.12, .62, t)) * .7);
    c = screen(clamp(c, 0., 1.), sky * smoothstep(.62, 1., t) * .22);
    c = mix(c, vec3(.06, .03, .10), ink * .92);
  } else if (style == 1) {   // manga: black, white and dots
    float t = level(mix(l, luma(src), .15));
    float tone = (1. - smoothstep(.26, .66, t)) * .60;
    float black = 1. - smoothstep(.15, .18, t);
    float v = 1. - max(max(dotted(q, 7.5, .785, tone * step(.03, tone)), black), ink);
    c = vec3(mix(.045, .985, v));
  } else if (style == 2) {   // anime: clean flat colours, blue shadows, light that spills over
    c = vivid(pow(flat_, vec3(.80)), 1.5);
    c = mix(c, cel(c, 5., .16), .8);
    c = mix(c, c * vec3(.72, .78, 1.18) + vec3(.02, .02, .07), 1. - smoothstep(.12, .52, l));
    c = screen(c, pow(glow, vec3(2.4)) * vec3(.55, .48, .42));
    c = mix(c, c * vec3(.22, .14, .24), fine * .95);
  } else if (style == 3) {   // cyberpunk: night, magenta and cyan light
    float s = 3.2 * unit / size.x;
    vec3 split = vec3(texture(photo, uv + vec2(s, 0)).r, src.g, texture(photo, uv - vec2(s, 0)).b);
    vec3 b = curve(mix(split, flat_, .35), 1.) * .92;
    float t = mix(luma(b), level(luma(b)), .5);
    c = mix(b, ramp(t * 1.08, vec3(.02, .01, .09), vec3(.20, .03, .42), vec3(.86, .07, .60), vec3(.14, .80, .95), vec3(.88, 1., 1.)), .68);
    float side = smoothstep(.25, .75, uv.x + (down - .5) * .25);
    c = soft(c, mix(vec3(.08, .62, .78), vec3(.82, .16, .62), side) * .8 + .1);
    c = screen(c, pow(glow, vec3(2.)) * mix(vec3(.0, .75, .95), vec3(1., .12, .70), side) * .75);
    c *= .90 + .10 * step(.38, fract(q.y / 4.));
    c *= 1. - smoothstep(.42, .85, edge) * .6;
  } else if (style == 4) {   // 80s: sunset colours on worn tape
    float s = 4.5 * unit / size.x, wob = (noise(vec2(floor(q.y / 5.), 7.)) - .5) * 1.6 * unit / size.x;
    vec2 o = uv + vec2(wob, 0);
    vec3 split = vec3(texture(photo, o + vec2(s, 0)).r, texture(photo, o).g, texture(photo, o - vec2(s, 0)).b);
    vec3 b = curve(mix(split, flat_, .3), .6);
    c = mix(vivid(b, 1.25), ramp(mix(luma(b), level(luma(b)), .6), vec3(.09, .02, .22), vec3(.42, .06, .55), vec3(.96, .16, .56), vec3(1., .55, .30), vec3(1., .93, .62)), .62);
    c = mix(c, soft(c, mix(vec3(.72, .28, .85), vec3(1., .52, .32), down)), .5);
    c = screen(c, pow(glow, vec3(2.2)) * vec3(.95, .30, .65) * .5);
    c *= .87 + .13 * smoothstep(.2, .5, abs(fract(q.y / 3.6) - .5) * 2.);
    c += grain * .07;
  } else if (style == 5) {   // 60s: a concert poster, flat loud inks and waves in the light
    float t = level(l);
    vec2 m = (uv - vec2(.5, .42)) * size / unit;
    float r = length(m), a = atan(m.y, m.x);
    float wave = fract(r / 92. + .22 * sin(a * 6. + r / 120.) + .10 * sin(a * 3. - r / 60.));
    vec3 sun = wave < .34 ? vec3(1., .80, .12) : wave < .67 ? vec3(1., .50, .10) : vec3(.98, .30, .52);
    float w = .012;
    c = vec3(.19, .04, .30);
    c = mix(c, vec3(.10, .42, .52), smoothstep(.20 - w, .20 + w, t));
    c = mix(c, vec3(.86, .12, .42), smoothstep(.36 - w, .36 + w, t));
    c = mix(c, vec3(1., .47, .13), smoothstep(.53 - w, .53 + w, t));
    c = mix(c, vec3(1., .84, .28), smoothstep(.68 - w, .68 + w, t));
    // Waves only in skies and white things: on skin they would hide the face.
    float most = max(flat_.r, max(flat_.g, flat_.b)), warm = (flat_.r - flat_.b) / max(most, .01);
    c = mix(c, sun, smoothstep(.80 - w, .80 + w, t) * (1. - smoothstep(.14, .20, warm)));
    c = mix(c, vivid(flat_, 1.6), .16);
    c = mix(c, vec3(.16, .03, .24), ink * .9);
    c += grain * .05;
  } else if (style == 6) {   // 70s: a record sleeve, brown, orange and mustard on paper
    vec3 b = mix(src, flat_, .55);
    float t = steps(level(luma(b)), 6., .30);
    c = ramp(t, vec3(.13, .06, .05), vec3(.46, .15, .07), vec3(.84, .37, .10), vec3(.93, .66, .22), vec3(.97, .90, .74));
    c = mix(c, vivid(b, 1.1) * vec3(1.10, .94, .70), .34);
    c = mix(c, c * vec3(.74, .52, .42), dotted(q, 5., .5, (1. - smoothstep(.2, .7, t)) * .35) * .55);
    c = screen(c, vec3(1., .55, .20) * pow(luma(glow), 2.) * .22);
    c = c * .93 + vec3(.055, .035, .02);
    c *= 1. - smoothstep(.45, .85, edge) * .4;
    c += grain * .12;
  } else {                   // comic: bright inks, dots in the shade, heavy lines
    vec3 b = curve(clamp(vivid(flat_ * mix(1., level(l) / max(l, .02), .4), 1.7), 0., 1.), .5);
    c = cel(b, 4., .10);
    float shade = 1. - smoothstep(.25, .80, level(l));
    c = mix(mix(c, vec3(1., .97, .88), .30), c * vec3(.86, .74, .80), dotted(q, 9., .35, shade * .8));
    c = mix(c, vec3(1., .98, .90), smoothstep(.80, .90, l) * .7);
    c = mix(c, vec3(.05, .04, .09), max(ink, 1. - smoothstep(.10, .13, l)));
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
