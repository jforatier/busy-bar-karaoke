import test from 'node:test';
import assert from 'node:assert/strict';
import { anim } from './art.mjs';
import { OPENINGS, bravoFrames, openingFrames } from './moments.mjs';

// Jingle Bells: first line at 3429 ms, one count = 857 ms.
const L = 3429;
const u = 857;

test('every opening ends empty at the "1" and hands its spark over where the comet starts (4, 4)', () => {
  for (const name of Object.keys(OPENINGS)) {
    const frames = openingFrames(name, L, u);
    assert.equal(frames.length, Math.ceil((L - u) / 100) + 1, name); // 10 fps until the "1"
    assert.ok(frames.at(-1).every((row) => row.every((c) => c === null)), `${name}: last frame empty`);
    assert.equal(frames.at(-2)[4][4], '#FFFFFF', `${name}: the spark's centre on (4, 4) just before the "1"`);
  }
});

test('the digit\'s corner stays clear from the count-in on', () => {
  const c = L - 3 * u;
  for (const name of Object.keys(OPENINGS)) {
    const f = openingFrames(name, L, u)[Math.ceil((c + 200) / 100)]; // past the corner's fade
    for (let y = 2; y < 16; y++) for (let x = 0; x < 9; x++) assert.equal(f[y][x], null, `${name} (${x},${y})`);
  }
});

test('BRAVO is 38 frames and leaves the bottom rows to the stage', () => {
  const frames = bravoFrames();
  assert.equal(frames.length, 38);
  for (const f of frames.slice(0, 27)) assert.ok(f[15].every((c) => c === null)); // until the flash
});

test('anim writes the bicycle1 header and BGRA key frames', () => {
  const buf = anim([[['#102030', null]], [['#405060C0', '#FFFFFF']]], 10);
  assert.equal(buf.toString('latin1', 0, 8), 'bicycle1');
  assert.deepEqual([buf[9], buf[10], buf[11], buf[16]], [2, 1, 2, 10]); // width, height, argb8888, fps
  assert.equal(buf.readUInt32LE(30), 2); // frames
  const frame0 = 34 + buf.readUInt32LE(18); // after the header and the sections
  assert.equal(buf[frame0], 0x10);
  assert.deepEqual([...buf.subarray(frame0 + 5, frame0 + 9)], [0x30, 0x20, 0x10, 0xff]); // BGRA
});
