import test from 'node:test';
import assert from 'node:assert/strict';
import { codeSlots, revealSlot } from './codeSlots.js';

test('discoveries persist in either order without duplicating marks', () => {
  const first=revealSlot({},'7');
  const both=revealSlot(first,'−');
  assert.deepEqual(codeSlots(both),['7','−']);
  assert.deepEqual(codeSlots(revealSlot(both,'−')),['7','−']);
  assert.deepEqual(codeSlots(revealSlot(revealSlot({},'−'),'7')),['−','7']);
  assert.deepEqual(codeSlots({bottom:true}),['7',null]);
});
