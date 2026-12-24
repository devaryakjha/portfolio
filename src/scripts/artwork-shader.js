// The halftone field behind every project card, shared by the page and by
// scripts/render-artwork-posters.mjs, which renders the still posters.
// Field space: y up, the card's height spans -1..1, x scales with the width.

export const scenes = { 'oore-build': 0, chek: 1, matty: 2, tagflow: 3, gpuicn: 4, anpec: 5, hero: 7 };
// The moment each poster shows. The live field starts here, so the swap is seamless.
export const posterTimes = [3.3, 0.8, 1.0, 3.5, 1.7, 1.7, 0, 0];

export const shader = /* wgsl */`
struct U { ink: vec4f, paper: vec4f, res: vec2f, mouse: vec2f, time: f32, hover: f32, scene: f32, cell: f32 };
@group(0) @binding(0) var<uniform> u: U;
var<private> e: f32; // one dot cell in field units, the softness of every edge

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}

fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn h1(n: f32) -> f32 { return fract(sin(n * 91.345) * 47453.5453); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2f(1, 0)), w.x), mix(hash(i + vec2f(0, 1)), hash(i + vec2f(1, 1)), w.x), w.y);
}
fn box(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - r; }
fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
fn fill(d: f32) -> f32 { return 1.0 - smoothstep(-e * 0.5, e * 0.5, d); }
fn stroke(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(w - e * 0.5, w + e * 0.5, abs(d)); }
fn ease(x: f32) -> f32 { let t = clamp(x, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn easeOut(x: f32) -> f32 { let t = 1.0 - clamp(x, 0.0, 1.0); return 1.0 - t * t * t; }
fn rot(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * p.x + s * p.y, -s * p.x + c * p.y); }

// Oore CI: a release is built layer by layer into one package, signed, then shipped.
fn isoFace(p: vec2f, L: f32, H: f32) -> vec4f {
  // Returns (right, left, top, edge) coverage for an isometric box L wide and H tall.
  let k = 0.866;
  let ar = p.x / k; let br = p.y - 0.5 * ar;
  let right = step(0.0, ar) * step(ar, L) * step(0.0, br) * step(br, H);
  let al = -p.x / k; let bl = p.y - 0.5 * al;
  let left = step(0.0, al) * step(al, L) * step(0.0, bl) * step(bl, H);
  let u = p.x / k; let w = 2.0 * (p.y - H);
  let ta = 0.5 * (w + u); let tc = 0.5 * (w - u);
  let top = step(0.0, ta) * step(ta, L) * step(0.0, tc) * step(tc, L);
  return vec4f(right, left, top, 0.0);
}
fn oore(p: vec2f, t: f32) -> f32 {
  let period = 4.2;
  let ph = fract(t / period);
  let L = 0.62;
  // Ship: the finished box slides off to the right and the next one starts.
  let ship = ease((ph - 0.86) / 0.14);
  let q = p - vec2f(ship * 0.9, -0.62 + ship * 0.52);
  let fade = 1.0 - ship;
  // Ghost of the whole package.
  let ghost = isoFace(p - vec2f(0.0, -0.62), L, L);
  var v = max(max(ghost.x, ghost.y), ghost.z) * 0.08;
  // Layers drop in one by one.
  let layers = 5.0;
  let built = ph / 0.62 * layers;
  let n = floor(built);
  let drop = 1.0 - easeOut(fract(built) / 0.7);
  var H = min(n, layers) / layers * L;
  let faces = isoFace(q, L, max(H, 0.0001)) * step(0.0001, H);
  v = max(v, (faces.x * 0.85 + faces.y * 0.52 + faces.z * 0.3) * fade);
  if (n < layers) {
    let slab = isoFace(q - vec2f(0.0, H + drop * 0.5), L, L / layers);
    let a = 1.0 - drop;
    v = max(v, (slab.x * 0.85 + slab.y * 0.52 + slab.z * 0.3) * mix(0.35, 1.0, a));
  }
  // Signed: a tick is pressed into the right face.
  let sign = ease((ph - 0.66) / 0.1) * fade;
  let fr = vec2f(q.x / 0.866, q.y - 0.5 * q.x / 0.866);
  let m = fr - vec2f(L * 0.5, L * 0.5);
  let tick = min(seg(m, vec2f(-0.14, 0.0), vec2f(-0.04, -0.1)), seg(m, vec2f(-0.04, -0.1), vec2f(0.15, 0.1)));
  let onRight = faces.x * (1.0 - step(0.999, ship));
  v = mix(v, 0.18, onRight * sign * fill(tick - e * 0.7));
  return v;
}

// Chek: an open book, one page turning at a time.
fn pageText(x: f32, y: f32, page: f32) -> f32 {
  // x runs from the spine (0) to the outer edge (1); y from the top (0) down.
  let row = floor((y - 0.12) / 0.095);
  if (row < 0.0 || row > 8.0 || (row == 4.0 && h1(page) > 0.5)) { return 0.0; }
  let len = select(0.55 + 0.33 * h1(row + page * 13.0), 0.35, row == 8.0);
  let inLine = step(abs(fract((y - 0.12) / 0.095) - 0.5), 0.2);
  return inLine * step(0.16, x) * step(x, 0.16 + len * 0.74) * 0.62;
}
fn paper(x: f32) -> f32 { return 0.04 + 0.22 * exp(-x * 9.0); } // gutter shadow by the spine
fn chek(p: vec2f, t: f32) -> f32 {
  let W = 0.82; let H = 0.6;
  let q = p - vec2f(0.0, 0.08);
  let period = 3.6;
  let n = floor(t / period);
  let phase = ease((fract(t / period) - 0.3) / 0.55);
  let c = cos(phase * 3.14159265);
  let x = abs(q.x) / W;
  let lift = 0.06 * (1.0 - x) * (1.0 - x);
  let y = (H - q.y - lift) / (2.0 * H);
  let inside = step(x, 1.0) * step(0.0, y) * step(y, 1.0);
  // The page block under the spread.
  let block = step(x, 1.0) * step(y, 1.07) * step(1.0, y) * (0.5 - 0.3 * x);
  var under = select(pageText(x, y, n * 2.0 + 3.0), pageText(x, y, n * 2.0), q.x < 0.0);
  under = select(under, pageText(x, y, n * 2.0 + 2.0), q.x < 0.0 && phase > 0.5);
  let outline = stroke(box(vec2f(q.x, q.y + lift - 0.0), vec2f(W, H), 0.015), e * 0.45) * 0.4;
  var v = max(max(inside * max(paper(x), under), block), outline);
  // The turning page covers 0..c*W, lit by how flat it lies.
  let edge = c * W;
  let turning = step(0.001, phase) * step(phase, 0.999);
  let onTurn = select(step(q.x, edge) * step(0.0, q.x), step(edge, q.x) * step(q.x, 0.0), c < 0.0) * turning;
  let tx = clamp(abs(q.x) / max(abs(edge), 0.001), 0.0, 1.0);
  let turnText = select(pageText(tx, y, n * 2.0 + 1.0), pageText(tx, y, n * 2.0 + 2.0), c < 0.0) * smoothstep(0.2, 0.7, abs(c));
  let turnPaper = 0.06 + (1.0 - abs(c)) * 0.6 * (0.35 + 0.65 * tx);
  v = mix(v, max(turnPaper, turnText), onTurn * inside);
  v = max(v, stroke(q.x - edge, e * 0.45) * step(0.0, y) * step(y, 1.0) * turning * 0.85);
  return v;
}

// Matty: messages land one after another, fast.
fn matty(p0: vec2f, t: f32) -> f32 {
  let p = (p0 - vec2f(0.0, 0.1)) / 1.3;
  var v = 0.0;
  let period = 1.3;
  let n = floor(t / period);
  let f = fract(t / period);
  // Arrive with a little overshoot.
  let s = clamp(f / 0.32, 0.0, 1.0);
  let r = s - 1.0;
  let slide = 1.0 + 1.6 * r * r * r + 0.6 * r * r;
  for (var i = 0; i < 6; i++) {
    let id = n - f32(i);
    let pos = f32(i) - 1.0 + slide;
    let y = -0.5 + pos * 0.3;
    let fade = select(clamp(s * 2.0, 0.0, 1.0), 1.0, i > 0) * (1.0 - smoothstep(0.3, 0.62, y));
    let q = p - vec2f(-0.05, y);
    let len = 0.45 + 0.75 * h1(id);
    let a = q - vec2f(-0.62, 0.0);
    let ball = 1.0 - smoothstep(0.1 - e * 0.5, 0.1 + e * 0.5, length(a));
    let avatar = ball * (0.4 + 0.5 * clamp(0.5 - (a.x + a.y) * 4.0, 0.0, 1.0)) * (0.6 + 0.4 * h1(id + 2.0));
    let name = fill(seg(q, vec2f(-0.44, 0.045), vec2f(-0.44 + 0.18 + 0.2 * h1(id + 5.0), 0.045)) - e * 0.45) * 0.9;
    let body = fill(seg(q, vec2f(-0.44, -0.05), vec2f(-0.44 + len, -0.05)) - e * 0.35) * 0.4;
    v = max(v, max(avatar, max(name, body)) * fade);
  }
  // Someone is already typing the next one.
  let typing = smoothstep(0.55, 0.65, f);
  for (var j = 0; j < 3; j++) {
    let b = 0.5 + 0.5 * sin(t * 9.0 - f32(j) * 0.9);
    v = max(v, fill(length(p - vec2f(-0.49 + f32(j) * 0.09, -0.62)) - 0.032) * typing * mix(0.3, 0.8, b));
  }
  return v;
}

// Tagflow: an exploded layout assembles into native widgets, then lets go.
fn tagflow(p: vec2f, t: f32) -> f32 {
  let period = 6.5;
  let ph = fract(t / period);
  let card = box(p - vec2f(0.0, 0.07), vec2f(0.62, 0.66), 0.05);
  let settle = ease((ph - 0.25) / 0.25) * (1.0 - ease((ph - 0.82) / 0.12));
  var v = fill(card) * 0.07 * settle + stroke(card, e * 0.45) * mix(0.12, 0.45, settle);
  for (var i = 0; i < 7; i++) {
    let fi = f32(i);
    var c = vec2f(0.0, 0.5); var b = vec2f(0.5, 0.075); var tone = 0.92; var image = 0.0;
    if (i == 1) { c = vec2f(0.0, 0.28); b = vec2f(0.5, 0.022); tone = 0.5; }
    if (i == 2) { c = vec2f(0.0, 0.17); b = vec2f(0.5, 0.022); tone = 0.5; }
    if (i == 3) { c = vec2f(-0.1, 0.06); b = vec2f(0.4, 0.022); tone = 0.5; }
    if (i == 4) { c = vec2f(-0.27, -0.25); b = vec2f(0.23, 0.18); image = 1.0; }
    if (i == 5) { c = vec2f(0.25, -0.25); b = vec2f(0.25, 0.18); image = 1.0; }
    if (i == 6) { c = vec2f(-0.15, -0.5); b = vec2f(0.35, 0.022); tone = 0.35; }
    let s = ease((ph - 0.05 - fi * 0.04) / 0.32) * (1.0 - ease((ph - 0.8 - fi * 0.015) / 0.15));
    let drift = vec2f(sin(t * 0.7 + fi * 2.1), cos(t * 0.6 + fi * 1.7)) * 0.05;
    let angle = 6.2831 * (fi / 7.0 + 0.1 * h1(fi + 11.0));
    let loose = c * 0.45 + vec2f(cos(angle) * 0.9, sin(angle) * 0.6) + drift;
    let center = mix(loose, c, s);
    let size = mix(b * 0.8, b, s);
    let q = rot(p - center - vec2f(0.0, 0.07), mix(-0.3 + 0.6 * h1(fi + 9.0), 0.0, s));
    let d = box(q, size, 0.03);
    // Image blocks are shaded like a photo placeholder.
    let shade = mix(tone, 0.2 + 0.5 * clamp(0.5 - q.y / size.y * 0.5 + q.x * 0.4, 0.0, 1.0), image);
    v = max(v, fill(d) * mix(0.55, shade, s));
  }
  return v;
}

// gpuicn: a small set of controls, each one used in turn.
fn gpuicn(p0: vec2f, t: f32) -> f32 {
  let p = (p0 - vec2f(0.0, 0.08)) / 1.2;
  let period = 1.6;
  let k = t / period;
  let turn = i32(floor(k) % 4.0);
  let f = fract(k);
  let act = sin(clamp(f / 0.8, 0.0, 1.0) * 3.14159);
  var v = 0.0;
  // Button: pressed in, darker for a moment.
  let bq = p - vec2f(-0.42, 0.28);
  let press = select(0.0, act, turn == 0);
  let button = box(bq / (1.0 - 0.05 * press), vec2f(0.4, 0.15), 0.06);
  v = max(v, fill(button) * mix(0.85, 0.55, press));
  // Switch: the knob slides across and the track fills.
  let sq = p - vec2f(0.52, 0.28);
  let on = select(f32(i32(floor(k / 4.0)) % 2), 1.0 - f32(i32(floor(k / 4.0)) % 2), turn > 1);
  let flip = select(on, mix(1.0 - on, on, ease(f / 0.4)), turn == 1);
  let track = box(sq, vec2f(0.26, 0.15), 0.15);
  v = max(v, fill(track) * mix(0.18, 0.7, flip) + stroke(track, e * 0.4) * 0.35);
  let kp = sq - vec2f(mix(-0.11, 0.11, flip), 0.0);
  let knob = 1.0 - smoothstep(0.11 - e * 0.5, 0.11 + e * 0.5, length(kp));
  v = mix(v, 0.08 + 0.25 * clamp((kp.x + kp.y) * 3.0 + 0.4, 0.0, 1.0), knob);
  // Slider: the thumb glides and the fill follows.
  let lq = p - vec2f(-0.2, -0.22);
  let goal = 0.15 + 0.7 * h1(floor(k / 4.0) + 3.0);
  let prev = 0.15 + 0.7 * h1(floor(k / 4.0) + 2.0);
  let x = mix(-0.6, 0.6, select(select(prev, goal, turn > 2), mix(prev, goal, ease(f / 0.7)), turn == 2));
  v = max(v, fill(seg(lq, vec2f(-0.6, 0.0), vec2f(0.6, 0.0)) - 0.025) * select(0.25, 0.8, lq.x < x));
  let thumb = lq - vec2f(x, 0.0);
  v = max(v, (1.0 - smoothstep(0.1 - e * 0.5, 0.1 + e * 0.5, length(thumb))) * (0.55 + 0.4 * clamp(0.5 - (thumb.x + thumb.y) * 3.0, 0.0, 1.0)));
  // Checkbox: fills, then the tick is cut out of it.
  let cq = p - vec2f(0.72, -0.22);
  let checked = select(ease(f / 0.35), 1.0, turn != 3);
  let checkbox = box(cq, vec2f(0.14), 0.04);
  let tick = min(seg(cq, vec2f(-0.07, 0.0), vec2f(-0.02, -0.06)), seg(cq, vec2f(-0.02, -0.06), vec2f(0.08, 0.06)));
  v = max(v, stroke(checkbox, e * 0.45) * 0.6);
  v = max(v, fill(checkbox) * checked * 0.85 * (1.0 - fill(tick - e * 0.45) * checked));
  return v;
}

// Anpec: read the chip, place the device in a tier.
fn anpec(p: vec2f, t: f32) -> f32 {
  var v = 0.0;
  let chip = p - vec2f(-0.45, 0.06);
  let body = box(chip, vec2f(0.3), 0.04);
  // A slow scan passes across the die.
  let scan = fract(t * 0.42);
  let dy = (chip.y - mix(0.3, -0.3, scan)) * 9.0;
  let band = exp(-dy * dy);
  v = max(v, fill(body) * (0.16 + 0.1 * clamp(0.5 - (chip.x + chip.y), 0.0, 1.0) + band * 0.3) + stroke(body, e * 0.45) * 0.55);
  v = max(v, fill(box(chip, vec2f(0.13), 0.02)) * (0.8 + band * 0.2));
  for (var i = 0; i < 5; i++) {
    let o = -0.2 + f32(i) * 0.1;
    let pins = min(min(seg(chip, vec2f(o, 0.33), vec2f(o, 0.42)), seg(chip, vec2f(o, -0.33), vec2f(o, -0.42))),
      min(seg(chip, vec2f(0.33, o), vec2f(0.42, o)), seg(chip, vec2f(-0.33, o), vec2f(-0.42, o))));
    v = max(v, fill(pins - e * 0.3) * 0.55);
  }
  // Signal bars: low, average or high.
  let cycle = t / 2.6;
  let tiers = array<i32, 3>(2, 0, 1);
  let picked = tiers[i32(floor(cycle) % 3.0)];
  let reveal = ease((fract(cycle) - 0.25) / 0.2) * (1.0 - ease((fract(cycle) - 0.9) / 0.1));
  for (var k = 0; k < 3; k++) {
    let h = 0.16 + f32(k) * 0.16;
    let bar = box(p - vec2f(0.38 + f32(k) * 0.2, -0.36 + h), vec2f(0.065, h), 0.015);
    let lit = select(0.0, reveal, k <= picked);
    v = max(v, max(stroke(bar, e * 0.4) * 0.3, fill(bar) * mix(0.12, 0.9, lit)));
  }
  // The reading travels from the chip to the meter.
  let travel = ease(fract(cycle) / 0.25);
  let trace = vec2f(mix(-0.03, 0.25, travel), 0.06);
  v = max(v, fill(seg(p, vec2f(-0.03, 0.06), vec2f(0.25, 0.06)) - e * 0.2) * 0.25);
  v = max(v, fill(length(p - trace) - 0.045) * (1.0 - step(0.999, travel)) * 0.9);
  return v;
}

// The hero panel: slow rings spread from behind the portrait.
fn hero(p: vec2f, t: f32) -> f32 {
  let r = length((p - vec2f(0.0, 0.06)) * vec2f(1.0, 1.1));
  let wave = 0.5 + 0.5 * sin(r * 6.5 - t * 0.8 + noise(p * 1.5 + t * 0.05) * 1.5);
  return smoothstep(0.55, 1.0, wave) * 0.3 * (1.0 - smoothstep(0.6, 1.9, r));
}

fn drift(p: vec2f, t: f32) -> f32 {
  return smoothstep(0.55, 0.85, noise(p * 2.2 + vec2f(t * 0.25, -t * 0.15))) * 0.6;
}

fn field(p: vec2f, t: f32) -> f32 {
  let s = i32(u.scene);
  if (s == 0) { return oore(p, t); }
  if (s == 1) { return chek(p, t); }
  if (s == 2) { return matty(p, t); }
  if (s == 3) { return tagflow(p, t); }
  if (s == 4) { return gpuicn(p, t); }
  if (s == 5) { return anpec(p, t); }
  if (s == 7) { return hero(p, t); }
  return drift(p, t);
}

@fragment fn fs(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  let id = floor(frag.xy / u.cell);
  let center = (id + 0.5) * u.cell;
  let local = frag.xy - center;
  e = 2.0 * u.cell / u.res.y;
  var p = (center - u.res * 0.5) / (u.res.y * 0.5) * vec2f(1.0, -1.0);
  // Under the pointer the grid acts like a loupe.
  let lens = u.hover * (1.0 - smoothstep(0.0, 0.55, length(p - u.mouse)));
  p = u.mouse + (p - u.mouse) * (1.0 - 0.3 * lens);
  let v = clamp(field(p, u.time) + lens * 0.06, 0.0, 1.0);
  let radius = mix(0.075, 0.48, v) * u.cell;
  let cover = 1.0 - smoothstep(radius - 0.7, radius + 0.7, length(local));
  let tone = mix(0.28, 1.0, smoothstep(0.0, 0.35, v));
  return vec4f(mix(u.paper.rgb, u.ink.rgb, cover * tone), 1.0);
}
`;
