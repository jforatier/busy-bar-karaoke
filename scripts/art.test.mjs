import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, png } from './art.mjs';

test('every stage is 72×16 and keeps the lyric rows dark (luminance ≤ 50 of 255, a lit window at most), so white and amber stay readable', () => {
  for (const [name, s] of Object.entries(STAGES)) {
    const g = s.build();
    assert.equal(g.length, 16, name);
    for (const row of g) assert.equal(row.length, 72, name);
    // Caps of the bold lyric sit on rows 7-13; motifs may sit at the far edges (curtains, a lit window in the roofs).
    for (let y = 7; y <= 13; y++)
      for (let x = 5; x < 62; x++) {
        const [r, gr, b] = [1, 3, 5].map((i) => parseInt(g[y][x].slice(i, i + 2), 16));
        assert.ok(0.2126 * r + 0.7152 * gr + 0.0722 * b <= 50, `${name} (${x},${y}) ${g[y][x]}`);
      }
  }
});

test('png writes an RGB PNG of the grid size', () => {
  const buf = png([['#FF0000', '#00FF00']]);
  assert.equal(buf.toString('latin1', 1, 4), 'PNG');
  assert.equal(buf.readUInt32BE(16), 2); // width
  assert.equal(buf.readUInt32BE(20), 1); // height
  assert.equal(buf[25], 2); // colour type RGB
});
