import test from 'node:test';
import assert from 'node:assert/strict';
import { PaperZoom } from './paperZoom.js';

test('paper snapshots the previous view and fades it across a round reset', () => {
  const paper=new PaperZoom();
  const world={zoom:1,camera:{x:.5,y:.5},phase:'play'};
  paper.update(world,1200,800);
  world.zoom=1.99; world.camera={x:.55,y:.48}; world.phase='pulse-out';
  const before=paper.update(world,1200,800);
  assert.ok(before.blend>.99);
  world.zoom=1; world.camera={x:.5,y:.5}; world.phase='pulse-in'; world.phaseTime=0;
  const after=paper.update(world,1200,800);
  assert.equal(after.reset,true);
  assert.equal(after.previousOpacity,1);
  assert.equal(after.current.file,'paper.webp');
  world.phaseTime=.4;
  assert.equal(paper.update(world,1200,800).previousOpacity,0);
});

test('repeated retries keep paper coordinates and tile sizes bounded', () => {
  const paper=new PaperZoom(), world={zoom:6,camera:{x:.65,y:.4},phase:'play'};
  for (let i=0;i<1000;i++) {
    world.zoom=6; world.camera={x:.65,y:.4}; world.phase='pulse-out';
    const out=paper.update(world,1920,1080);
    assert.ok(out.current.size<1024);
    world.zoom=1; world.camera={x:.5,y:.5}; world.phase='pulse-in'; world.phaseTime=0;
    const into=paper.update(world,1920,1080);
    assert.equal(into.reset,true);
    assert.equal(into.current.size,512);
  }
});

test('paper switches to the blended tile when crossing a zoom level', () => {
  const paper=new PaperZoom(), world={zoom:1.999999,camera:{x:.5,y:.5},phase:'play'};
  const before=paper.update(world,1000,700);
  world.zoom=2;
  const after=paper.update(world,1000,700);
  assert.equal(before.next.file,after.current.file);
  assert.ok(Math.abs(before.next.size-after.current.size)<.001);
  assert.equal(after.blend,0);
});

test('both paper layers pan exactly with the symbols at every detail level', () => {
  const paper=new PaperZoom(), world={zoom:3.2,camera:{x:.5,y:.5},phase:'play'};
  const before=paper.update(world,1200,800);
  world.camera={x:.53,y:.48};
  const after=paper.update(world,1200,800);
  const wrap=(v,m)=>((v%m)+m)%m;
  for (const key of ['current','next']) {
    const a=before[key], b=after[key];
    const [ax,ay]=a.position.split(' ').map(parseFloat);
    const [bx,by]=b.position.split(' ').map(parseFloat);
    assert.ok(Math.abs(wrap(bx-ax,a.size)-wrap(-.03*3.2*1200,a.size))<1e-8);
    assert.ok(Math.abs(wrap(by-ay,a.size)-wrap(.02*3.2*800,a.size))<1e-8);
  }
});
