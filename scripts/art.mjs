// The app's art, drawn by code at build time (specs/02): one stage per song mood, a 72×16 background behind the song
// list and the lyrics, and the launcher icon. A song picks its stage by name in song.json ("stage"); `default` when it
// names none. The song openings and BRAVO, which move, are in moments.mjs.
// Grids are rows of "#RRGGBB" (opaque), "#RRGGBBAA" (partial alpha, blended by the bar in an .anim) or null
// (transparent). `writeArt()` writes src/images/stage_<name>.png (git-ignored, rebuilt by every build) and the launcher.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const IMAGES_DIR = join(SRC, 'images');

export const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase()).join('');
export const mix = (a, b, t) => toHex(hex(a).map((x, i) => x + (hex(b)[i] - x) * t));
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ramp = (stops, t) => {
  const s = clamp(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i], stops[i + 1], s - i);
};

/** A cell's RGBA bytes: null is transparent, "#RRGGBBAA" carries its alpha. */
const rgba = (c) => (c ? [...hex(c), c.length === 9 ? parseInt(c.slice(7), 16) : 255] : [0, 0, 0, 0]);

/** An 8-bit PNG: RGB (colour type 2) for an opaque grid, RGBA (6) when any cell is transparent or partial. */
export function png(g) {
  const w = g[0].length;
  const h = g.length;
  const opaque = g.every((row) => row.every((c) => c && c.length === 7));
  const bpp = opaque ? 3 : 4;
  const raw = Buffer.alloc(h * (w * bpp + 1));
  g.forEach((row, y) => row.forEach((c, x) => raw.set(rgba(c).slice(0, bpp), y * (w * bpp + 1) + 1 + x * bpp)));
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, opaque ? 2 : 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/**
 * A firmware animation (.anim, "bicycle1", argb8888, firmware assets/animations/README.md): a 34-byte header, the
 * sections (start, end, offset of the start frame, name), then every frame as a raw key frame of BGRA pixels. The
 * bar plays it at its own fps. One "default" section over all frames.
 */
export function anim(frames, fps) {
  const w = frames[0][0].length;
  const h = frames[0].length;
  const HEADER = 34;
  const section = Buffer.concat([Buffer.alloc(12), Buffer.from('default\0', 'utf8')]);
  section.writeUInt32LE(0, 0);
  section.writeUInt32LE(frames.length - 1, 4);
  section.writeUInt32LE(HEADER + section.length, 8);
  const body = frames.map((g) => {
    const px = Buffer.from(g.flatMap((row) => row.flatMap((c) => { const [r, gr, b, a] = rgba(c); return [b, gr, r, a]; })));
    const head = Buffer.alloc(5);
    head.writeUInt8(0x10, 0); // pixels raw, mask "fully set"
    head.writeUInt16LE(0, 1);
    head.writeUInt16LE(px.length, 3);
    return Buffer.concat([head, px]);
  });
  const hdr = Buffer.alloc(HEADER);
  hdr.write('bicycle1', 0, 'latin1');
  hdr.set([0, w, h, 2], 8); // flags, width, height, colour mode 2 = argb8888
  hdr.writeUInt16LE(0, 12); // longest mask
  hdr.writeUInt16LE(w * h * 4, 14); // longest pixel block
  hdr.set([fps, 0], 16);
  hdr.writeUInt32LE(section.length, 18);
  hdr.writeUInt32LE(body.reduce((a, b) => a + b.length, 0), 22);
  hdr.writeUInt32LE(1, 26);
  hdr.writeUInt32LE(frames.length, 30);
  return Buffer.concat([hdr, section, ...body]);
}

// Stage rules: rows 6-15 (the lyric, caps on 7-13) stay near-black tinted, so white and amber keep full contrast;
// colour and motifs live in rows 0-5 and at the far edges, dim enough for the comet's rainbow to read over them;
// a floor of about (6,6,16) everywhere against banding on the LEDs.
const W = 72;
const H = 16;

/** A vertical gradient (top, middle, floor) with a soft glow left of centre, where the lyric starts. */
function base(top, mid, floor, glow) {
  return Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      const a = Math.max(0, 1 - Math.hypot((x - 9) / 14, (y - 7.5) / 10));
      return toHex(hex(ramp([top, mid, floor, floor], y / 15)).map((v, i) => v + glow[i] * a * a));
    }),
  );
}
const dot = (g, x, y, c, a = 1) => {
  if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = mix(g[y][x], c, a);
};
/** Faint stars at fixed places (seeded), brighter near the top. */
function stars(g, n, seed, rows = 5, c = '#8890C0') {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() ** 1.6 * rows);
    dot(g, x, y, c, 0.25 + 0.35 * rnd());
  }
}

/** Each stage: `accent` colours the song's credit on the list; `build()` draws the 72×16 background. */
export const STAGES = {
  // A plain night stage, for songs that name none.
  default: { accent: '#C89CFF', build: () => base('#1C1636', '#100C22', '#08060F', [12, 10, 24]) },
  // A moonlit street: indigo sky, faint stars, roofs at the right with one candle-lit window.
  moonlight: {
    accent: '#7CC4FF',
    build() {
      const g = base('#1A1E52', '#0E1034', '#06061A', [10, 12, 30]);
      stars(g, 14, 7);
      const roof = (x) => (x < 58 ? 13 - (x - 54) * 0.5 : x < 62 ? 11 + (x - 58) * 0.5 : x < 65 ? 12 : x < 68 ? 12 - (x - 65) : 9 + (x - 68) * 0.7);
      for (let x = 54; x < W; x++) for (let y = Math.ceil(roof(x)); y < H; y++) g[y][x] = '#04040E';
      for (let x = 54; x < W; x++) dot(g, x, Math.ceil(roof(x)) - 1, '#2A3070', 0.6);
      dot(g, 66, 13, '#C07820', 0.75);
      dot(g, 66, 14, '#C07820', 0.55);
      dot(g, 60, 13, '#C07820', 0.35);
      return g;
    },
  },
  // Snow by night: deep blue, flakes thinning downwards, a dim snowy ground.
  snow: {
    accent: '#7CC4FF',
    build() {
      const g = base('#142C5C', '#0A1838', '#060A1C', [8, 14, 30]);
      stars(g, 22, 3, 7, '#B8C8F0');
      for (let x = 0; x < W; x++) {
        const h = 14.6 + 0.6 * Math.sin(x / 5) + 0.4 * Math.sin(x / 2.3);
        for (let y = Math.ceil(h); y < H; y++) g[y][x] = mix(g[y][x], '#3A4870', 0.55);
      }
      return g;
    },
  },
  // A Christmas mantel: burgundy dusk, a pine garland along the top with gold and red baubles.
  mantel: {
    accent: '#6EE8C0',
    build() {
      const g = base('#3A0C1C', '#1C0610', '#0C0408', [26, 10, 6]);
      for (let x = 0; x < W; x++) {
        const sag = 1 + Math.round(1.2 * Math.sin((Math.PI * (x % 18)) / 18));
        for (let y = 0; y <= sag; y++) g[y][x] = ramp(['#082414', '#10402A', '#1E5A34'], (y === sag ? 0.2 : 0.7) + 0.2 * ((x * 7) % 3 === 0));
      }
      for (let x = 9; x < W; x += 18) {
        dot(g, x, 3, '#C82838', 0.8);
        dot(g, x, 4, '#7A1020', 0.8);
        dot(g, x + 1, 3, '#FF8070', 0.4);
      }
      for (let x = 0; x < W; x += 18) dot(g, x + 1, 2, '#D09020', 0.7);
      return g;
    },
  },
  // A holy night: violet blue, a guiding star at the top right, a pale hill.
  'holy-night': {
    accent: '#C89CFF',
    build() {
      const g = base('#1E1650', '#100C30', '#08061A', [14, 10, 30]);
      stars(g, 10, 11);
      const [sx, sy] = [64, 2];
      dot(g, sx, sy, '#FFF0B0', 0.9);
      const glow = [[1, 0, 0.5], [-1, 0, 0.5], [0, 1, 0.5], [0, -1, 0.5], [2, 0, 0.25], [-2, 0, 0.25], [0, 2, 0.3], [0, 3, 0.15], [1, 1, 0.12], [-1, 1, 0.12], [1, -1, 0.12], [-1, -1, 0.12]];
      for (const [dx, dy, a] of glow) dot(g, sx + dx, sy + dy, '#FFD060', a);
      for (let x = 0; x < W; x++) {
        const h = 13.4 + 2.2 * Math.cos((x - 60) / 14);
        for (let y = Math.ceil(h); y < H; y++) g[y][x] = mix(g[y][x], '#2A2858', 0.45);
      }
      return g;
    },
  },
  // Naples at dusk: rose-violet sky, a volcano at the right with an ember and a smoke wisp, a funicular track.
  naples: {
    accent: '#FFB880',
    build() {
      const g = base('#4A1838', '#1E0C24', '#0A0614', [26, 10, 14]);
      const top = (x) => (x < 61 ? 15 - (x - 50) * 1.1 : x < 65 ? 3 : 3 + (x - 65) * 1.3);
      for (let x = 50; x < W; x++) for (let y = Math.ceil(top(x)); y < H; y++) g[y][x] = mix('#1A0C1C', '#0A0610', clamp((y - 3) / 12));
      for (let x = 52; x < 62; x += 2) dot(g, x, Math.round(top(x) + 1.5), '#5A3A40', 0.7);
      dot(g, 62, 3, '#E05018', 0.7);
      dot(g, 63, 3, '#FF8030', 0.5);
      dot(g, 64, 3, '#E05018', 0.5);
      for (const [x, y, a] of [[63, 2, 0.35], [64, 1, 0.3], [65, 1, 0.25], [66, 0, 0.2], [67, 0, 0.15]]) dot(g, x, y, '#A090A0', a);
      return g;
    },
  },
  // A street party: paper bunting across the top, a warm magenta night.
  fiesta: {
    accent: '#6EE8C0',
    build() {
      const g = base('#3A0C2A', '#1A0618', '#0E040C', [30, 8, 14]);
      const FLAGS = ['#B02868', '#C89818', '#28A050', '#2890C0', '#8838C0', '#D05818'];
      for (let x = 0; x < W; x++) dot(g, x, 0, '#806060', 0.35);
      for (let k = 0, x0 = 1; x0 < W; k++, x0 += 8) {
        for (let y = 0; y < 4; y++) for (let x = x0 + Math.floor(y / 2); x < x0 + 6 - Math.ceil(y / 2); x++) dot(g, x, y, FLAGS[k % 6], y === 3 ? 0.3 : 0.45);
        dot(g, x0 + 2, 1, '#000000', 0.5); // the cut-out
      }
      return g;
    },
  },
  // A cabaret: red velvet curtains at both edges, a scalloped valance and a gold fringe.
  cabaret: {
    accent: '#FF8CB0',
    build() {
      const g = base('#2A0818', '#14040C', '#0A0308', [24, 4, 8]);
      const velvet = (x, y, dark) => ramp(['#1A0208', '#4A0614', '#8A1424', '#C83040'], (0.25 + 0.55 * (0.5 + 0.5 * Math.cos(x * 2.1))) * (y < 6 ? 1 : 0.72) * dark);
      for (let y = 0; y < H; y++) {
        const w = y >= 6 && y < 10 ? 5 : 4; // the curtain's tie-back bulge
        for (let x = 0; x < w; x++) g[y][x] = velvet(x, y, 0.85 - 0.15 * (x / w));
        for (let x = W - w; x < W; x++) g[y][x] = velvet(W - 1 - x, y, 0.85 - 0.15 * ((W - 1 - x) / w));
      }
      for (let x = 0; x < W; x++) {
        const sc = x % 8 < 1 || x % 8 > 6 ? 1 : 2; // scallops
        for (let y = 0; y < sc; y++) g[y][x] = ramp(['#2A030C', '#500818', '#701020'], y === 0 ? 0.9 : 0.5);
        if (x % 2 === 0) dot(g, x, sc, '#C89028', 0.3);
      }
      for (const x of [3, 4, 67, 68]) dot(g, x, 8, '#C89028', 0.6);
      return g;
    },
  },
};

/**
 * The launcher icon (8×8, front): a microphone held like the 🎤 emoji, light from the top right: a round silver head
 * with a highlight, a 2-row gold collar, a pink handle in three tones.
 */
const ICON = { a: '#5E6478', b: '#A8AEC0', c: '#D8DCE8', W: '#FFFFFF', y: '#C87010', Y: '#FFC020', G: '#FFE68A', d: '#9A1450', p: '#E02A78', P: '#FF7CB0' };
export const LAUNCHER = ['.....bc.', '....abWc', '....aabb', '...yYaa.', '..yYG...', '.dpP....', 'dpP.....', 'dp......'].map((r) => [...r].map((ch) => ICON[ch] ?? null));

/** The volume box's fill: the stage's own dark tone under the lyric, opaque enough to hide the line behind it. */
export const tone = (grid) => mix(grid[12][36], '#000000', 0.35) + 'F2';

/** Writes the launcher icon and every stage as src/images/stage_<name>.png; returns name → { accent, tone } for the generated module. */
export function writeArt() {
  mkdirSync(IMAGES_DIR, { recursive: true });
  writeFileSync(join(SRC, 'appmeta', 'icon_front_8x8.png'), png(LAUNCHER));
  const out = {};
  for (const [name, s] of Object.entries(STAGES)) {
    const g = s.build();
    writeFileSync(join(IMAGES_DIR, `stage_${name}.png`), png(g));
    out[name] = { accent: `${s.accent}FF`, tone: tone(g) };
  }
  return out;
}
