import test from 'node:test';
import assert from 'node:assert/strict';
import { rate, still, effort, MOVING, TYPING, REST } from '../app/world/pace.js';
import { chairs } from '../app/world/office.js';

const s = (o = {}) => ({ calm: false, wall: false, idle: 5, lively: false, tower: false, walking: false, standing: false, typing: false, ...o });

test('a quiet office is drawn once and held', () => {
  assert.equal(rate(s()), 0);
  assert.equal(rate(s({ tower: true, typing: true })), 0);
  assert.deepEqual(effort(0, s(), false, 3), { passing: false, keepShadows: false, reuse: false });
});
test('hands type slowly, and rest when nobody has touched the mouse for a while', () => {
  assert.equal(rate(s({ typing: true })), TYPING);
  assert.equal(rate(s({ typing: true, idle: REST + 1 })), 0);
  assert.equal(rate(s({ typing: true, calm: true })), 0);
  assert.equal(rate(s({ standing: true })), TYPING);
});
test('a wall display goes on without a mouse', () => {
  assert.equal(rate(s({ wall: true, idle: 9999 })), TYPING);
  assert.equal(rate(s({ wall: true, tower: true, idle: 9999 })), TYPING);
  assert.equal(still(s({ wall: true, idle: 9999 })), false);
});
test('full speed is only for the camera and for people on their way', () => {
  assert.equal(rate(s({ lively: true })), MOVING);
  assert.equal(rate(s({ walking: true })), MOVING);
  assert.equal(rate(s({ lively: true, tower: true })), MOVING);
});
test('a picture drawn in passing is never the one that is held', () => {
  assert.equal(effort(MOVING, s({ lively: true }), true, 0).passing, true);
  assert.equal(effort(TYPING, s({ typing: true }), false, 0).passing, false);
  assert.equal(effort(0, s(), false, 0).passing, false);
  assert.equal(effort(TYPING, s({ typing: true }), false, Infinity).reuse, false); // the first one after a turn
});
test('shadows are kept while only the camera moves', () => {
  assert.equal(effort(MOVING, s({ lively: true }), true, 0).keepShadows, true);
  assert.equal(effort(MOVING, s({ lively: true, walking: true }), true, 0).keepShadows, false);
  assert.equal(effort(MOVING, s({ walking: true }), false, 0).keepShadows, false);
  assert.equal(effort(0, s(), false, 0).keepShadows, false);
});
test('typing hands do not need everything anew, but now and then they get it', () => {
  assert.equal(effort(TYPING, s({ typing: true }), false, 0).reuse, true);
  assert.equal(effort(TYPING, s({ typing: true }), false, 12).reuse, false);
  assert.equal(effort(TYPING, s({ typing: true }), true, 0).reuse, false);
});
test('helpers keep their chairs when the list is in a new order', () => {
  const first = chairs(['a', 'b', 'c'], undefined, 3);
  assert.deepEqual([...first], [['a', 0], ['b', 1], ['c', 2]]);
  assert.deepEqual([...chairs(['c', 'a', 'b'], first, 3)], [['c', 2], ['a', 0], ['b', 1]]);
  assert.deepEqual([...chairs(['d', 'c', 'a', 'b'], first, 3)], [['d', 1], ['c', 2], ['a', 0]]); // no chair left for the one idle longest
  assert.deepEqual([...chairs(['b'], first, 3)], [['b', 1]]);
});
