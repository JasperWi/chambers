import test from 'node:test';
import assert from 'node:assert/strict';
import { BurnTrail, burnSampleSpacing } from './src/burnTrail.js';

const emptyWorld=()=>({leftMargin:40,rightEdge:970,lines:[],links:[],bends:[]});

test('smaller stamps are sampled closer together near walls',()=>{
  assert.ok(burnSampleSpacing(5)<burnSampleSpacing(15));
  assert.ok(burnSampleSpacing(15)<burnSampleSpacing(Infinity));
});

test('burn trail starts at the right mark, samples movement, and fades on crossing',()=>{
  const trail=new BurnTrail(1000,700),world=emptyWorld();
  trail.move(600,350,world);
  assert.equal(trail.state,'idle');
  trail.move(trail.source.x,trail.source.y,world);
  assert.equal(trail.state,'drawing');
  assert.equal(trail.sourceMarks.length,5);
  assert.deepEqual(trail.marks[0],{...trail.source,source:true,angle:0,scale:1});
  trail.move(800,350,world);
  assert.ok(trail.marks.length>80);
  world.lines.push({x:800,y:300,age:1,detached:false});
  trail.move(800,250,world);
  assert.equal(trail.state,'fading');
  trail.update(1,world);
  assert.equal(trail.state,'idle');
  assert.equal(trail.marks.length,0);
  trail.move(600,350,world);
  assert.equal(trail.state,'idle');
});

test('moving lines also extinguish the trail',()=>{
  const trail=new BurnTrail(1000,700),world=emptyWorld();
  trail.move(trail.source.x,trail.source.y,world);
  trail.move(600,350,world);
  world.lines.push({x:600,y:350,age:1,detached:false});
  trail.update(.01,world);
  assert.equal(trail.state,'fading');
});

test('baked stamps can be discarded without ending the active trail',()=>{
  const trail=new BurnTrail(1000,700),world=emptyWorld();
  trail.move(trail.source.x,trail.source.y,world);
  trail.move(900,350,world);
  const count=trail.marks.length;
  trail.discardPainted(count);
  assert.equal(trail.marks.length,0);
  assert.equal(trail.state,'drawing');
  trail.move(890,350,world);
  assert.ok(trail.marks.length>0);
});

test('a stationary cursor keeps producing burn stamps',()=>{
  const trail=new BurnTrail(1000,700),world=emptyWorld();
  trail.move(trail.source.x,trail.source.y,world);
  trail.discardPainted(trail.marks.length);
  trail.update(.05,world);
  assert.ok(trail.marks.length>=5);
  assert.ok(trail.marks.every(mark=>mark.x===trail.last.x && mark.y===trail.last.y));
});
