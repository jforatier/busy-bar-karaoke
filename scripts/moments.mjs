// The app's moments, drawn by code at build time (specs/02): a song's opening, from Start to its first sung line, and
// the BRAVO finale. Each is a 72×16 one-shot firmware animation (.anim) the app sends once: the bar plays it at its own
// fps, which costs the app nothing while it plays. Written to src/animations/ (git-ignored, rebuilt by every build),
// each in two identical copies (_a, _b): the bar does not replay an animation whose path is the one already shown.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAGES, anim, clamp, hex, mix, ramp, toHex } from './art.mjs';

const ANIMATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'animations');
const W = 72;
const H = 16;
const FPS = 10; // 100 ms a frame: smooth enough for a flight, small enough to ship two copies of every opening

// ---------- Drawing helpers ----------
const blank = (w = W, h = H) => Array.from({ length: h }, () => Array(w).fill(null));
const range = (n, f) => Array.from({ length: n }, (_, t) => f(t));
const alphaHex = (a) => Math.round(clamp(a) * 255).toString(16).padStart(2, '0').toUpperCase();
const inG = (g, x, y) => y >= 0 && y < g.length && x >= 0 && x < g[0].length;
const set = (g, x, y, c) => {
  if (inG(g, x, y)) g[y][x] = c;
};
/** A colour at partial strength: blended into an opaque pixel, or alone with alpha on an empty one. */
function soft(g, x, y, c, a) {
  if (a <= 0.03 || !inG(g, x, y)) return;
  const under = g[y][x];
  if (under && under.length === 7) g[y][x] = mix(under, c.slice(0, 7), clamp(a));
  else if (under) {
    const na = Math.max(parseInt(under.slice(7), 16) / 255, a);
    g[y][x] = mix(under.slice(0, 7), c.slice(0, 7), a / na) + alphaHex(na);
  } else g[y][x] = c.slice(0, 7) + alphaHex(a);
}
/** Fills the pixels whose centre is inside `inside(x, y)` with `col(x, y)`: binary edges, crisp on LEDs. */
function fill(g, inside, col) {
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) if (inside(x + 0.5, y + 0.5)) g[y][x] = col(x, y);
}
const segD = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const inPoly = (pts) => (x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Light from the top right: -1 (bottom-left) .. 1 (top-right) around a centre. */
const lightK = (x, y, cx, cy, r) => clamp((x - cx - (y - cy)) / (2 * r), -1, 1);
const breath = (t, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / n);
const easeSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const glow = (g, cx, cy, r, c, a) => {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < r) soft(g, x, y, c, a * (1 - d / r) ** 2);
    }
};
const twinkle = (g, x, y, a, c = '#FFF8D8') => {
  soft(g, x, y, c, a);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) soft(g, x + dx, y + dy, '#FFE68A', 0.4 * a);
};
/** Hue-shifted light over a sprite: shadows lean violet bottom-left, highlights warm top-right. */
function shade(g, s) {
  const h = g.length;
  const w = g[0].length;
  return g.map((row, y) =>
    row.map((c, x) => {
      if (!c) return null;
      const k = x / (w - 1) - y / (h - 1);
      let rgb = hex(c);
      rgb = k < 0 ? rgb.map((v, i) => v + ([40, 24, 96][i] - v) * s * -k) : rgb.map((v, i) => v + ([255, 248, 210][i] - v) * s * k);
      if ((y === 0 || !g[y - 1][x]) && (x === w - 1 || !g[y][x + 1])) rgb = rgb.map((v) => v + (255 - v) * 0.2);
      return toHex(rgb);
    }),
  );
}

// ---------- Materials (hue-shifted ramps, shadow -> light) ----------
const MOON = ['#8A6A30', '#C09A50', '#E8C870', '#F8E6A0', '#FFFADC'];
const GOLD = ['#9A3E10', '#E08A18', '#FFC830', '#FFE68A', '#FFFBE0'];
const WAX = ['#9A7058', '#C8A080', '#EED8B8', '#FFF4E0'];
const FLAME = ['#E04810', '#FF9020', '#FFD040', '#FFF8D0'];
const LEAF = ['#0E3A28', '#18603A', '#2E8A44', '#5AB858', '#A8E080'];
const OAK = ['#3A1C14', '#6A3A20', '#9A5A2C', '#C88844'];
const CHESTNUT = ['#3A160E', '#6A2C14', '#9A4A1E', '#C8742E', '#F0A858'];
const STRAW = ['#A06010', '#E0A020', '#FFD848', '#FFF0A0'];
const RED = ['#7A0C20', '#C81E30', '#FF4A48', '#FFA090'];
const SKIN = ['#A85A48', '#D88868', '#F4B490', '#FFE0C8'];
const LAVA = ['#2E1E3A', '#5A3A50', '#8A5A60', '#C08A78', '#F0C8A0'];
const PINK = ['#9A1450', '#E02A78', '#FF5C9C', '#FFB0D0'];
const VELVET = ['#2A0208', '#6A0A18', '#A81828', '#E04050'];
/** The app's comet colours (src/main.ts). */
const RAINBOW = ['#FF3D8B', '#FFB000', '#FFE14D', '#3DDC84', '#3DDCFF', '#B04DFF'];

// ---------- The opening grammar ----------
// Three acts on the song's own clock, T = { L: first sung line, c: count-in start, u: one count, x, e } in ms of audio
// from the play call (the counts "3" "2" "1" start at c, c + u, c + 2u = L - u):
//  1. the scene (0 -> x = L - 2u): the song's story on the full 72×16, over the stage already on screen; from the
//     count-in on, the left 12 columns stay clear for the app's digit;
//  2. the exit (x -> e = L - u, during the "2"): the scene leaves its own way and fades ((1 - e)^1.8, eased) while a
//     spark born in it (the moon's star, the crater's ember…) flies to the digit and lands at (4, 4), where and when
//     the app's comet starts bouncing on the "1";
//  3. the last frame is empty: the app's own count-in "1" and lyrics take over.
const fade = (c, k) => (!c || k <= 0.02 ? null : c.slice(0, 7) + alphaHex((c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1) * k));

/** The comet the scene hands over: a 3×3 white star with the app's 6-sample rainbow streak, from `from` to (4, 4). */
function spark(g, t, x0, e, from) {
  if (t < x0) return;
  const end = e - 100;
  const at = (tt) => {
    const k = easeSine((tt - x0) / (end - x0));
    return [from[0] + (4 - from[0]) * k, from[1] + (4 - from[1]) * k - 5 * Math.sin(Math.PI * k) * (from[1] > 3 ? 1 : 0.4)];
  };
  for (let n = 6; n >= 1; n--) {
    const tt = t - (n * 260) / 6;
    if (tt < x0) continue;
    const [px, py] = at(tt).map(Math.round);
    for (const dy of [0, 1]) if (inG(g, px, py + dy)) g[py + dy][px] = RAINBOW[n % 6];
  }
  const [sx, sy] = at(t).map(Math.round);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) set(g, sx + dx, sy + dy, '#FFFFFF');
}

/** Moonrise (Au clair de la lune): the full moon rises behind the roofs, the stars come out, a window lights up; at
 *  the "2" the moon goes on rising out of the sky and drops a star: the comet. */
function moonrise(t, T) {
  const g = blank();
  const stage = STAGES.moonlight.build();
  [[16, 2], [24, 4], [31, 1], [39, 3], [46, 1], [51, 4], [20, 0]].forEach(([x, y], k) =>
    twinkle(g, x, y, clamp((t - 400 - k * 260) / 400) * (0.65 + 0.35 * Math.sin(t / 300 + k * 2))),
  );
  const mx = 60;
  const my = t < T.x ? 15 - 10 * easeOut(t / T.x) : 5 - 14 * ((t - T.x) / (T.e - T.x)) ** 2;
  glow(g, mx, my, 13, '#FFE8A0', 0.4 * clamp(t / 800));
  fill(g, (x, y) => Math.hypot(x - mx, y - my) < 4.8, (x, y) => ramp(MOON, 0.5 + 0.6 * lightK(x, y, mx, my, 4.8)));
  for (const [dx, dy] of [[-1, 1], [1, -2], [-2, -1]]) {
    const [x, y] = [Math.round(mx + dx), Math.round(my + dy)];
    if (inG(g, x, y) && g[y][x]) g[y][x] = MOON[1]; // craters
  }
  const roof = (x) => (x < 58 ? 13 - (x - 54) * 0.5 : x < 62 ? 11 + (x - 58) * 0.5 : x < 65 ? 12 : x < 68 ? 12 - (x - 65) : 9 + (x - 68) * 0.7);
  for (let x = 54; x < W; x++) for (let y = Math.ceil(roof(x)) - 1; y < H; y++) g[y][x] = stage[y][x]; // the moon rises behind the roofs
  const win = clamp((t - 1500) / 400);
  if (win > 0) {
    set(g, 66, 13, mix('#C07820', '#FFD060', win));
    set(g, 66, 14, mix('#C07820', '#FFB040', win));
    glow(g, 66, 13.5, 4, '#FFB040', 0.35 * win);
  }
  return g;
}

/** A can-can dancer from the waist down, kicking by K (0 down, 1 high), hip at (hx, hy). */
function dancer(g, hx, hy, K) {
  const th = ((-78 + 160 * K) * Math.PI) / 180;
  const fx = hx + 1 + 10.5 * Math.cos(th);
  const fy = hy - 10.5 * Math.sin(th);
  fill(g, (x, y) => segD(x, y, hx - 1.2, hy, hx - 1.2, 17) < 1.1, (x) => ramp(SKIN, x < hx - 1 ? 0.35 : 0.7)); // standing leg
  fill(g, (x, y) => segD(x, y, hx + 1, hy, fx, fy) < 1.2, (x, y) => ramp(SKIN, 0.45 + 0.5 * clamp(((x - hx) * -Math.sin(th) - (y - hy) * Math.cos(th)) / 1.2)));
  fill(g, (x, y) => Math.hypot(x - (hx + 1 + 3 * Math.cos(th)), y - (hy - 3 * Math.sin(th))) < 1.2, () => PINK[2]); // garter
  fill(g, (x, y) => Math.hypot(x - fx, y - fy) < 1.3, (x, y) => ramp(RED, 0.55 + 0.4 * lightK(x, y, fx, fy, 1.3))); // shoe
  const LACE = ['#B0A8C0', '#E8E4F0', '#FFFFFF'];
  for (const [r, stops] of [[5.4, RED], [4.2, LACE], [3, RED], [1.8, LACE]])
    fill(
      g,
      (x, y) => Math.hypot((x - hx) / 1.15, y - hy - 1.5) < r + 0.5 * Math.sin(Math.atan2(y - hy - 1.5, x - hx) * 9) && y > hy - 2.5,
      (x, y) => ramp(stops, 0.45 + 0.5 * lightK(x, y, hx, hy, r)),
    );
}
/** Kick line (Can-Can): the red curtain opens on three dancers kicking on the beat, a ripple along the line; at the
 *  "2" the last high kick throws the spark and the line sinks off the stage. */
function kickline(t, T) {
  const g = blank();
  const beats = [T.c - T.u, T.c, T.c + T.u, T.c + 2 * T.u];
  const sink = t > T.x + 100 ? 16 * easeSine((t - T.x - 100) / (T.e - T.x - 100)) : 0;
  [22, 38, 54].forEach((hx, i) => {
    const K = Math.max(0, ...beats.map((b) => Math.exp(-(((t - b - i * 90) / 230) ** 2)))) * (t > T.x + 150 ? 0.3 : 1);
    dancer(g, hx, 11 + sink, K);
  });
  const edge = 36 - 32 * easeOut(t / 900);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = x < 36 ? edge - x : x - (71 - edge); // > 0 inside a curtain half
      if (d <= 0) continue;
      const fold = 0.5 + 0.5 * Math.cos((x < 36 ? x - edge : x - (71 - edge)) * 1.9);
      g[y][x] = ramp(VELVET, (0.25 + 0.6 * fold) * (d < 1.5 ? 0.6 : 1) * (y < 2 ? 1.1 : 1));
    }
  return g;
}

/** Funicular (Funiculì, Funiculà): Vesuvius fills the stage, the red car climbs its track to the summit; at the "2"
 *  the crater flares and its ember is the comet, while the big mountain fades back to the stage's small one. */
function funicular(t, T) {
  const g = blank();
  const inM = inPoly([[11, 16.5], [55, 3.5], [63, 3.5], [80, 16.5]]);
  fill(g, inM, (x, y) => ramp(LAVA, 0.3 + 0.85 * lightK(x, y, 59, 9, 12) - (y > 12 ? 0.08 : 0)));
  fill(g, (x, y) => inM(x, y) && y > 13 + 0.6 * Math.sin(x / 3), (x, y) => ramp(LEAF, 0.25 + 0.3 * ((x + y) % 3 === 0)));
  for (let x = 14; x <= 56; x++) set(g, x, Math.round(15 - (x - 13) * 0.26), '#F0E4D0'); // the track
  const cx = Math.round(15 + easeSine(t / (T.x - 50)) * 39);
  const cy = Math.round(15 - (cx - 13) * 0.26);
  for (let x = cx - 3; x <= cx + 2; x++) for (let y = cy - 3; y <= cy - 1; y++) set(g, x, y, ramp(RED, y === cy - 3 ? 0.85 : x === cx - 3 ? 0.25 : 0.55));
  set(g, cx - 1, cy - 2, '#FFF0C0'); // windows
  set(g, cx + 1, cy - 2, '#FFF0C0');
  const rnd = seeded(9);
  for (let k = 0; k < 6; k++) {
    const age = (t / 1800 + rnd()) % 1; // smoke
    soft(g, Math.round(59 + 5 * age + Math.sin(age * 7 + k)), Math.round(2.6 - age * 3.6), '#E8E0F0', 0.7 * (1 - age));
  }
  const flare = t > T.x - 150 ? Math.exp(-(((t - T.x) / 200) ** 2)) : 0;
  glow(g, 59, 3, 6 + 4 * flare, '#FF7020', 0.25 + 0.5 * flare);
  set(g, 58, 3, '#FF6020');
  set(g, 59, 3, '#FFA040');
  set(g, 60, 3, '#FF6020');
  return g;
}

/** Sleigh (Jingle Bells): a one-horse open sleigh dashes through the snow from left to right, its bells glinting; at
 *  the "2" a bell's glint flies back as the comet while the sleigh rides off. */
const sleighX = (t, T) => -14 + (86 * t) / T.e;
function sleigh(t, T) {
  const g = blank();
  const rnd = seeded(4);
  for (let k = 0; k < 34; k++) {
    const x0 = rnd() * W;
    const y = ((rnd() * 16 + t / 260) % 17) - 1;
    soft(g, Math.round(x0 + 1.2 * Math.sin(t / 500 + k)), Math.round(y), '#E8F0FF', 0.55 + 0.3 * rnd()); // snow
  }
  const x0 = sleighX(t, T);
  const gal = Math.sin((2 * Math.PI * t) / 320);
  fill(g, inPoly([[x0, 8], [x0 + 2, 12], [x0 + 10, 12], [x0 + 11, 9], [x0 + 8, 10], [x0 + 3, 10], [x0 + 2, 8]]), (x, y) => ramp(RED, 0.4 + 0.5 * lightK(x, y, x0 + 6, 10, 5)));
  fill(g, (x, y) => Math.hypot((x - x0 - 4.5) / 2.6, (y - 7.6) / 2.2) < 1, (x, y) => ramp(['#5A3418', '#8A5A30', '#C08A50'], 0.4 + 0.5 * lightK(x, y, x0 + 4.5, 7.6, 2.5))); // the sack
  set(g, Math.round(x0 + 4.5), 6, '#E02838');
  for (let x = Math.round(x0); x <= Math.round(x0 + 11); x++) set(g, x, 13, GOLD[2]); // the runner
  set(g, Math.round(x0 + 12), 12, GOLD[3]);
  set(g, Math.round(x0 + 12), 11, GOLD[2]);
  for (let x = Math.round(x0 + 10); x <= Math.round(x0 + 16); x++) set(g, x, 10, '#8A5A30'); // the shafts
  const hx = x0 + 20; // the horse, galloping
  fill(g, (x, y) => Math.hypot((x - hx) / 4.2, (y - 9) / 2) < 1, (x, y) => ramp(CHESTNUT, 0.4 + 0.5 * lightK(x, y, hx, 8.5, 4)));
  fill(g, (x, y) => segD(x, y, hx + 3, 8.4, hx + 5.2, 5) < 1.3, () => ramp(CHESTNUT, 0.6));
  fill(g, (x, y) => Math.hypot((x - hx - 6.2) / 1.9, (y - 5.2) / 1.2) < 1, (x, y) => ramp(CHESTNUT, 0.55 + 0.3 * lightK(x, y, hx + 6, 5, 1.5)));
  set(g, Math.round(hx + 4.6), 3, CHESTNUT[2]); // ear
  set(g, Math.round(hx + 3.6), 5, CHESTNUT[0]); // mane
  set(g, Math.round(hx + 2.8), 6, CHESTNUT[0]);
  set(g, Math.round(hx - 4.6), 9, CHESTNUT[0]); // tail
  set(g, Math.round(hx - 5.4), 10, CHESTNUT[0]);
  for (const [lx, ph] of [[hx - 3, 1], [hx - 2, -1], [hx + 2, -1], [hx + 3, 1]]) fill(g, (x, y) => segD(x, y, lx, 10.5, lx + 1.6 * gal * ph, 13.8) < 0.6, () => CHESTNUT[1]);
  const glint = 0.5 + 0.5 * Math.sin(t / 110);
  set(g, Math.round(hx + 3), 8, mix(GOLD[2], '#FFFFFF', glint)); // bells
  set(g, Math.round(x0 + 10), 9, mix(GOLD[2], '#FFFFFF', 1 - glint));
  for (let k = 0; k < 4; k++) soft(g, Math.round(x0 - 1 - k * 1.5), Math.round(13 - (k % 2)), '#FFFFFF', 0.6 - k * 0.13); // snow spray
  return g;
}

/** A dancing cockroach in a sombrero with maracas, 16×16, frame t of an 8-step dance. */
function cockroach(t) {
  const g = blank(16, 16);
  const s = Math.sin((2 * Math.PI * t) / 8);
  const bob = t % 4 < 2 ? 0 : 1;
  for (const side of [-1, 1]) {
    const y1 = 0.6 + (side * s > 0 ? 0 : 1);
    fill(g, (x, y) => segD(x, y, 7.5 + side * 1.5, 5 + bob, 7.5 + side * 6.2, y1 + bob) < 0.55, () => CHESTNUT[1]); // antennae
  }
  fill(g, (x, y) => Math.hypot((x - 7.5) / 3.8, (y - 11.4 - bob) / 3.6) < 1, (x, y) => ramp(CHESTNUT, 0.45 + 0.55 * lightK(x, y, 7.5, 10.5 + bob, 3.6)));
  for (let y = 10; y < 15; y++) set(g, 7, y + bob, mix(CHESTNUT[0], CHESTNUT[1], 0.5));
  fill(g, (x, y) => Math.hypot((x - 7.5) / 2.6, (y - 7.6 - bob) / 1.6) < 1, (x, y) => ramp(CHESTNUT, 0.55 + 0.4 * lightK(x, y, 7.5, 7.5 + bob, 2.5)));
  set(g, 6, 7 + bob, '#FFFFFF'); // eyes
  set(g, 8, 7 + bob, '#FFFFFF');
  fill(g, (x, y) => Math.hypot((x - 7.5) / 7, (y - 5.6 - bob) / 1.1) < 1, (x, y) => ramp(STRAW, 0.35 + 0.5 * lightK(x, y, 7.5, 5 + bob, 6))); // brim
  fill(g, (x, y) => Math.hypot((x - 7.5) / 2.8, (y - 4.6 - bob) / 3) < 1 && y < 5.6 + bob, (x, y) => ramp(STRAW, 0.4 + 0.6 * lightK(x, y, 7.5, 3 + bob, 3)));
  for (let x = 5; x <= 10; x++) set(g, x, 4 + bob, x % 2 ? '#E02838' : '#28A050'); // the band
  for (const side of [-1, 1]) {
    const hy = 10 + bob - 2.4 * s * side;
    const hx = 7.5 + side * 6.2;
    fill(g, (x, y) => segD(x, y, 7.5 + side * 3, 10.5 + bob, hx, hy) < 0.55, () => CHESTNUT[2]); // arms
    const [mx, my] = [Math.round(hx + side * 0.3), Math.round(hy - 1)];
    set(g, mx, my, side < 0 ? '#FF4040' : '#40D870'); // maracas
    set(g, mx, my - 1, side < 0 ? '#FFA0A0' : '#A0FFB8');
    const lift = side * s > 0.3 ? 1 : 0;
    set(g, Math.round(7.5 + side * 2.5), 15 - lift, CHESTNUT[1]); // feet
    set(g, Math.round(7.5 + side * 3.3), 15 - lift, CHESTNUT[0]);
  }
  return g;
}
/** Cucarachas (La Cucaracha): a cockroach couple hops in from the right and dances, maracas on the beat; at the "2" a
 *  maraca's glint is the comet and the couple scurries off. */
function cucarachas(t, T) {
  const g = blank();
  const ph = Math.floor(t / 167) % 8;
  const run = t > T.x + 100 ? 40 * easeSine((t - T.x - 100) / (T.e - T.x - 100)) ** 1.5 : 0;
  const enter = 26 * (1 - easeOut(t / 700));
  [[30, false], [50, true]].forEach(([x, flip], k) => {
    const spr = shade(cockroach((ph + k * 4) % 8), 0.22);
    const bx = Math.round(x + enter + run * (1 + 0.2 * k));
    spr.forEach((r, y) => (flip ? r.slice().reverse() : r).forEach((c, xx) => c && set(g, bx + xx, y, c)));
  });
  return g;
}

/** Candle (Silent Night): a light falls from the star and lights a tall candle, whose halo warms the stage; at the
 *  "2" a spark rises from the flame and the candle fades. */
function candle(t) {
  const g = blank();
  const cx = 42;
  const lit = clamp((t - 1000) / 450);
  if (t < 1100) {
    // the light falling from the stage's star (64, 2) to the wick (42.5, 5)
    const k = easeSine(t / 1000);
    for (let n = 0; n < 5; n++) {
      const kk = clamp(k - n * 0.05);
      soft(g, Math.round(64 - 21.5 * kk), Math.round(2 + 3 * kk - 4 * Math.sin(Math.PI * kk)), '#FFE68A', 0.9 - n * 0.18);
    }
  }
  glow(g, cx + 0.5, 4.5, 10 * lit + 0.1, '#FFA030', (0.32 + 0.08 * breath(t / 100, 16)) * lit);
  for (let x = cx - 8; x <= cx + 9; x++) soft(g, x, 15, '#FFA030', 0.18 * lit * (1 - Math.abs(x - cx - 0.5) / 9)); // light on the floor
  fill(g, (x, y) => x >= cx - 2 && x <= cx + 3 && y >= 7, (x, y) => ramp(WAX, 0.1 + 0.85 * ((x - cx + 2) / 5) + (y === 7 ? 0.15 : 0) + 0.12 * lit));
  set(g, cx + 3, 8, WAX[3]); // drips
  set(g, cx + 3, 9, WAX[2]);
  set(g, cx - 2, 8, WAX[1]);
  set(g, cx, 6, '#3A2418'); // wick
  set(g, cx + 1, 6, '#3A2418');
  if (lit > 0) {
    const sway = 0.4 * Math.sin(t / 380);
    const h = 1.6 + 3.6 * lit;
    fill(
      g,
      (x, y) => {
        const r = y < 4.4 ? (y - (6 - h)) * 0.6 : 1.8 - (y - 4.4) * 0.5;
        return y > 6 - h && y < 6.6 && Math.abs(x - cx - 0.5 - (sway * (6 - y)) / h) < r * Math.min(1, lit * 1.5);
      },
      (x, y) => ramp(FLAME, 0.35 + 0.65 * (1 - Math.abs(x + 0.5 - cx - 0.5 - sway) / 1.6) * (1 - (y - 2) / 6)),
    );
  }
  const HOLLY = [[cx - 5, 14, LEAF[2]], [cx - 4, 14, LEAF[3]], [cx - 4, 15, LEAF[1]], [cx - 3, 15, LEAF[2]], [cx + 6, 14, LEAF[3]], [cx + 5, 15, LEAF[2]], [cx + 6, 15, LEAF[1]], [cx + 4, 15, '#E02838'], [cx - 3, 14, '#FF4040']];
  for (const [x, y, c] of HOLLY) set(g, x, y, c);
  return g;
}

/** Tree (We Wish You a Merry Christmas): a big fir lights up from the bottom, light by light, gifts at its foot; its
 *  star pops on top as the count starts, the lights twinkle on the beat; at the "2" the star shoots off: the comet. */
function tree(t, T) {
  const g = blank();
  const cx = 54.5;
  const half = (y) => (y < 2 ? -1 : y < 6 ? (y - 1.5) * 1.1 : y < 10 ? (y - 5.2) * 1.2 + 1.6 : (y - 9.4) * 1.3 + 3);
  fill(g, (x, y) => y > 1.5 && y < 14 && Math.abs(x - cx) < half(y), (x, y) => ramp(LEAF, 0.3 + 0.5 * lightK(x, y, cx, 8, 7) + ((y === 5 || y === 9 || y === 13) && Math.abs(x + 0.5 - cx) > half(y + 0.5) - 1.5 ? -0.25 : 0)));
  fill(g, (x, y) => Math.abs(x - cx) < 1.5 && y > 13.5, (x) => ramp(OAK, x > cx ? 0.8 : 0.4)); // trunk
  for (const [gx, w, c1, c2] of [[44, 5, RED, GOLD[3]], [62, 4, ['#1A2A7A', '#2A50C8', '#5A8AF0', '#A8C8FF'], '#E8ECF4']]) {
    fill(g, (x, y) => x >= gx && x < gx + w && y >= 12, (x, y) => ramp(c1, 0.4 + 0.4 * lightK(x, y, gx + w / 2, 13.5, w / 2))); // gifts
    for (let y = 12; y < H; y++) set(g, gx + Math.floor(w / 2), y, c2);
    for (let x = gx; x < gx + w; x++) set(g, x, 13, c2);
  }
  const LIGHTS = [[50, 13, '#FF4040'], [55, 12, '#FFD040'], [59, 13, '#40D8FF'], [52, 10, '#FF5CA8'], [57, 10, '#FFD040'], [54, 8, '#40D8FF'], [51, 7, '#FFD040'], [56, 6, '#FF4040'], [53, 4, '#FF5CA8'], [55, 3, '#FFD040']];
  const beat = [T.c, T.c + T.u].reduce((a, b) => Math.max(a, Math.exp(-(((t - b) / 120) ** 2))), 0);
  LIGHTS.forEach(([x, y, c], k) => {
    const at = (k * (T.c - 150)) / LIGHTS.length;
    const pop = Math.exp(-(((t - at - 120) / 120) ** 2));
    g[y][x] = mix(mix(c, '#103020', 0.6), c, clamp((t - at) / 120));
    if (pop > 0.2 || (beat > 0.3 && k % 2 === Math.round(t / T.u) % 2)) soft(g, x + 1, y - 1, '#FFFFFF', 0.6 * Math.max(pop, beat));
  });
  const star = clamp((t - T.c + 150) / 150);
  if (star > 0 && t < T.x) {
    for (const [x, y, c] of [[54, 1, GOLD[2]], [55, 0, GOLD[3]], [55, 1, GOLD[4]], [56, 1, GOLD[2]], [55, 2, GOLD[1]]]) soft(g, x, y, c, star);
    glow(g, 55, 1, 5, '#FFE68A', 0.35 * star);
  }
  return g;
}

/** Each opening: its scene, and where its spark (the comet to be) leaves from. A song names its opening in song.json. */
export const OPENINGS = {
  moonrise: [moonrise, () => [60, 5]],
  kickline: [kickline, () => [24, 2]],
  funicular: [funicular, () => [59, 2]],
  sleigh: [sleigh, (T) => [Math.round(sleighX(T.x, T) + 23), 8]],
  cucarachas: [cucarachas, () => [31, 8]],
  candle: [candle, () => [42, 2]],
  tree: [tree, () => [55, 1]],
};

/** The frames of an opening for a song whose first line is sung at L ms of audio, counted in by u ms per count. */
export function openingFrames(name, L, u) {
  const [scene, source] = OPENINGS[name];
  const T = { L, u, c: L - 3 * u, x: L - 2 * u, e: L - u };
  const n = Math.ceil(T.e / (1000 / FPS)) + 1;
  return range(n, (f) => {
    const t = (f * 1000) / FPS;
    if (f === n - 1) return blank();
    const k = t <= T.x ? 1 : (1 - easeSine((t - T.x) / (T.e - 100 - T.x))) ** 1.8;
    const well = clamp((T.c - t) / 200); // the digit's corner: open before the count-in, clear from it on
    const g = scene(t, T).map((r, y) => r.map((p, x) => fade(p, k * (x < 12 && y >= 2 ? Math.max(well, clamp((x - 9) / 3)) : 1))));
    spark(g, t, T.x, T.e, source(T));
    return g;
  });
}

// ---------- BRAVO ----------
const LETTERS = {
  B: ['######.', '##...##', '##...##', '##..##.', '#####..', '##..##.', '##...##', '##...##', '##...##', '######.'],
  R: ['######.', '##...##', '##...##', '##...##', '######.', '####...', '##.##..', '##..##.', '##...##', '##...##'],
  A: ['..###..', '.##.##.', '##...##', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##'],
  V: ['##...##', '##...##', '##...##', '##...##', '##...##', '.##.##.', '.##.##.', '..###..', '..###..', '...#...'],
  O: ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.'],
  '!': ['##', '##', '##', '##', '##', '##', '..', '..', '##', '##'],
};
/** A letter's ramp: hue-shifted dark at the bottom, cream at the top. */
const letterRamp = (c) => [mix(c, '#281860', 0.55), c, mix(c, '#FFF8D2', 0.55)];

/** BRAVO! (3.2 s at 12 fps): the letters drop in one by one with a bounce, each in a rainbow hue, confetti falls and
 *  fades before the bottom rows, a soft flash turns the letters gold, sparkles follow. Transparent around: the song's
 *  stage shows through. */
export function bravoFrames() {
  const word = 'BRAVO!';
  const xs = [];
  for (let k = 0, x = 13; k < word.length; x += LETTERS[word[k]][0].length + 2, k++) xs.push(x);
  const rnd = seeded(5);
  const conf = range(44, () => ({ x: rnd() * W, t0: rnd() * 20, v: 0.35 + rnd() * 0.3, ph: rnd() * 6, c: RAINBOW[Math.floor(rnd() * 6)] }));
  const sparks = range(10, () => ({ x: 8 + Math.floor(rnd() * 58), y: Math.floor(rnd() * 13), t0: 28 + Math.floor(rnd() * 9) }));
  return range(38, (f) => {
    const g = blank();
    for (const c of conf) {
      const age = f - c.t0;
      if (age < 0) continue;
      const y = -1 + age * c.v * 1.6;
      const a = 0.9 * clamp((13 - y) / 3); // gone before row 13
      const cx = Math.round(c.x + 1.5 * Math.sin(c.ph + age * 0.5));
      soft(g, cx, Math.round(y), c.c, a);
      if (Math.floor(age / 2 + c.ph) % 2) soft(g, cx + 1, Math.round(y), c.c, 0.66 * a);
    }
    [...word].forEach((ch, k) => {
      const tt = (f - k * 3) / 7;
      if (tt < 0) return;
      const bounce = tt >= 1 ? 0 : tt < 0.6 ? -12 * (1 - tt / 0.6) ** 2 : -1.6 * Math.sin((Math.PI * (tt - 0.6)) / 0.4);
      const stops = letterRamp(f >= 29 ? '#FFB000' : RAINBOW[k % 6]);
      LETTERS[ch].forEach((row, ry) =>
        [...row].forEach((p, rx) => {
          const py = 3 + Math.round(bounce) + ry;
          if (p === '#' && py >= 0 && py <= 14) g[py][xs[k] + rx] = ramp(stops, 1 - ry / 9 + (rx >= row.length - 2 ? 0.1 : 0));
        }),
      );
    });
    if (f >= 28 && f < 34) {
      const a = 0.8 * (1 - easeSine((f - 28) / 5)) ** 1.8;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) soft(g, x, y, '#FFFFFF', a);
    }
    for (const s of sparks) {
      const age = f - s.t0;
      if (age >= 0 && age <= 6) twinkle(g, s.x, s.y, Math.sin((Math.PI * age) / 6), '#FFFFFF');
    }
    return g;
  });
}

/** Writes one moment as animations/<name>_a.anim and _b.anim (identical: the app alternates them). */
export function writeMoment(name, frames, fps = FPS) {
  mkdirSync(ANIMATIONS_DIR, { recursive: true });
  const file = anim(frames, fps);
  for (const copy of ['a', 'b']) writeFileSync(join(ANIMATIONS_DIR, `${name}_${copy}.anim`), file);
}
