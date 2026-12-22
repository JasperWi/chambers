import test from 'node:test';
import assert from 'node:assert/strict';
import { StarChasingWorld, ROUND_SECONDS, WILD_ROUND_SECONDS, PULSE_SECONDS, symbolsOverlap } from './starChasing.js';
import { symbolCatalog } from './symbolCatalog.js';

function advance(world, seconds) {
  for (let elapsed=0; elapsed<seconds; elapsed+=.05) world.update(.05);
}
function finishPulse(world) {
  for (let i=0;i<100 && world.phase!=='play';i++) world.update(.05);
}

test('bowls start with exactly one flipped symbol and successful rounds change family', () => {
  const world=new StarChasingWorld([{x:.5,y:.5,size:.03,odd:true},{x:.3,y:.3,size:.03}]);
  assert.equal(world.family,'bowl');
  assert.equal(world.points.filter((_,i)=>world.flipped(i)).length,1);
  advance(world,ROUND_SECONDS+.01);
  assert.equal(world.phase,'pulse-out');
  finishPulse(world);
  assert.equal(world.phase,'play');
  assert.notEqual(world.family,'bowl');
  assert.equal(world.imageFor(world.oddIndex),symbolCatalog[world.family].odd);
});

test('losing the odd symbol pulses back to the starting bowls', () => {
  const world=new StarChasingWorld();
  world.resetRound('cross',world.startPoints);
  world.time=10;
  world.zoom=2;
  world.camera={x:.75,y:.5};
  world.points[world.oddIndex]={x:.25,y:.5,size:.08};
  world.update(.05);
  assert.equal(world.phase,'pulse-out');
  assert.equal(world.failed,true);
  finishPulse(world);
  assert.equal(world.phase,'play');
  assert.equal(world.family,'bowl');
  assert.equal(world.time,0);
});

test('camera follows the pointer independently of the odd symbol', () => {
  const points=[{x:.4,y:.4,size:.03},{x:.6,y:.6,size:.03}];
  const a=new StarChasingWorld(points), b=new StarChasingWorld(points);
  a.oddIndex=0; b.oddIndex=1;
  a.steer(100,0,100,100); b.steer(100,0,100,100);
  for (let i=0;i<40;i++) {
    a.update(.05); b.update(.05);
    assert.deepEqual(a.camera,b.camera);
    assert.equal(a.zoom,b.zoom);
  }
  assert.ok(a.camera.x>.5 && a.camera.y<.5);
});

test('rounds reuse assets for density while signed count stays limited', () => {
  const world=new StarChasingWorld();
  const signed=world.refillPoints([],'signed');
  const cross=world.refillPoints([],'cross');
  const bowl=world.refillPoints([],'bowl');
  const spark=world.refillPoints([],'spark');
  const wild=world.refillPoints(bowl,'wild');
  assert.equal(ROUND_SECONDS,12);
  assert.equal(signed.length,15);
  assert.equal(new Set(signed.map(p=>p.x)).size,5);
  assert.equal(new Set(signed.map(p=>p.y)).size,3);
  assert.equal(cross.length,105);
  assert.equal(bowl.length,65);
  assert.equal(spark.length,49);
  assert.equal(wild.length,29);
  assert.ok(wild.every(p=>p.x>=.28 && p.x<=.72 && p.y>=.28 && p.y<=.72));
  assert.ok(signed.every(p=>p.size>=.18));
  for (const [family,points] of Object.entries({signed,cross,bowl,spark,wild})) {
    for (let i=0;i<points.length;i++) for (let j=0;j<i;j++)
      assert.equal(symbolsOverlap(points[i],points[j]),false);
    world.resetRound(family,points);
    const files=points.map((_,i)=>world.imageFor(i));
    assert.ok(files.every(Boolean));
    assert.equal(new Set(files).size,Math.min(points.length,symbolCatalog[family].normal.length+(symbolCatalog[family].odd ? 1 : 0)));
  }
  world.resetRound('wild',wild);
  advance(world,2);
  assert.ok(world.zoom>1);
});

test('the odd symbol can be chosen away from the center', () => {
  const world=new StarChasingWorld();
  const points=[{x:.25,y:.3,size:.03},{x:.5,y:.5,size:.03},{x:.75,y:.7,size:.03}];
  const random=Math.random;
  try {
    Math.random=()=>0;
    world.resetRound('cross',points);
    assert.equal(world.oddIndex,0);
    Math.random=()=>.99;
    world.resetRound('cross',points);
    assert.equal(world.oddIndex,2);
  } finally { Math.random=random; }
});

test('Star Chasing finishes after every family has been visited', () => {
  const world=new StarChasingWorld([{x:.5,y:.5,size:.03,odd:true}]);
  world.visited=new Set(['bowl','cross','signed','spark','wild']);
  advance(world,ROUND_SECONDS+.1);
  assert.equal(world.finished,true);
});

test('wild gets twice the normal zoom duration', () => {
  const world=new StarChasingWorld();
  world.resetRound('wild',[{x:.5,y:.5,size:.04,odd:true}]);
  advance(world,ROUND_SECONDS+.1);
  assert.equal(world.phase,'play');
  assert.equal(WILD_ROUND_SECONDS,ROUND_SECONDS*2);
  advance(world,WILD_ROUND_SECONDS-ROUND_SECONDS+.1);
  assert.equal(world.phase,'pulse-out');
});
