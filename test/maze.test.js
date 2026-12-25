import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMine, distances, isOpen, N, LANTERNS } from '../src/maze.js';

test('every mine is fully connected with distinct, reachable lanterns', () => {
  for (let i = 0; i < 500; i++) {
    const m = generateMine();
    const d = distances(m.g, m.start.x, m.start.y);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
      if (isOpen(m.g, x, y)) assert.ok(d[y * N + x] >= 0, `unreachable ${x},${y}`);
    assert.equal(new Set(m.lanterns.map((l) => `${l.x},${l.y}`)).size, LANTERNS);
    assert.equal(d[m.lift.y * N + m.lift.x], 1);
  }
});
