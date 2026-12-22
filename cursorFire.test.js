import test from 'node:test';
import assert from 'node:assert/strict';
import { flameScaleForDistance, advanceFlameScale, resetFlameScale } from './src/cursorFire.js';

test('flame size eases smoothly near walls',()=>{
  assert.equal(flameScaleForDistance(1),0);
  assert.equal(flameScaleForDistance(Infinity),1.15);
  assert.ok(flameScaleForDistance(3)-flameScaleForDistance(2)<.06);
  assert.ok(flameScaleForDistance(16)>.35);
  assert.ok(flameScaleForDistance(16)>flameScaleForDistance(8));
  assert.ok(flameScaleForDistance(30)<1);
});

test('a small flame waits before growing again',()=>{
  const state={scale:1,recovery:0};
  advanceFlameScale(state,.1,.2,.2);
  const small=state.scale;
  advanceFlameScale(state,1,2,.5);
  assert.equal(state.scale,small);
  advanceFlameScale(state,1,2,.7);
  advanceFlameScale(state,1,2,.2);
  assert.ok(state.scale>small && state.scale<1);
});

test('recovery grows in 20 percent bursts with a matching flare',()=>{
  const state={scale:.1,recovery:0};
  advanceFlameScale(state,1.15,2,.01);
  assert.ok(Math.abs(state.scale-.12)<1e-9);
  assert.equal(state.burstGlow,1);
  advanceFlameScale(state,1.15,2,.01);
  assert.equal(state.scale,.12);
});

test('reset restores full flame and clears recovery',()=>{
  const state={scale:.1,recovery:2};
  resetFlameScale(state);
  assert.deepEqual(state,{scale:1.15,recovery:0,burstWait:0,burstGlow:0});
});
