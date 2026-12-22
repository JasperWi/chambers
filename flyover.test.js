import test from 'node:test';
import assert from 'node:assert/strict';
import { FlyoverWorld } from './src/flyoverWorld.js';

test('flyover steers horizontally and keeps replenishing hills',()=>{
  const world=new FlyoverWorld();
  world.steer(1000,1000);
  for (let i=0;i<100;i++) world.update(.05);
  assert.ok(world.camera>0);
  assert.ok(world.hills.some(h=>h.depth>1.3));
  const hill={x:world.camera,depth:.5,size:.15};
  const far=world.project(hill,1000,700);
  hill.depth=.1;
  const near=world.project(hill,1000,700);
  assert.ok(near.width>far.width);
  assert.ok(near.y>far.y);
  hill.depth=6;
  assert.ok(world.project(hill,1000,700).y<700*.6);
  assert.equal(world.distanceOpacity(hill.depth),0);
  hill.depth=1.05;
  assert.ok(world.project(hill,1000,700).y<700*.6);
  world.steer(0,1000);
  for (let i=0;i<100;i++) world.update(.05);
  assert.ok(world.bank<0);
});

test('distant hills fade almost completely',()=>{
  const world=new FlyoverWorld();
  assert.equal(world.distanceOpacity(6),0);
  assert.ok(world.distanceOpacity(5.5)<.05);
  assert.equal(world.distanceOpacity(1),1);
  assert.ok(world.hills.every(hill=>hill.submersion>=.45 && hill.submersion<=1.10));
  assert.ok(world.atmosphere(3)<.4);
});

test('hills keep their world orientation while the camera turns',()=>{
  const world=new FlyoverWorld();
  const hill={x:1,depth:1,yaw:.2};
  const before=world.projectSlice(hill,0,1000,700);
  world.bank=1;
  assert.notEqual(world.projectSlice(hill,0,1000,700).x,before.x);
  assert.equal(hill.yaw,.2);
  assert.notEqual(world.projectSlice(hill,-.08,1000,700).scale,world.projectSlice(hill,.08,1000,700).scale);
});

test('near hills remain until they pass behind the camera',()=>{
  const world=new FlyoverWorld();
  assert.equal(world.behindCamera({x:0,depth:-.20,size:.3,yaw:0}),false);
  assert.equal(world.behindCamera({x:0,depth:-.3,size:.3,yaw:0}),true);
  assert.ok(world.atmosphere(3)<world.atmosphere(.5));
});

test('visible peaks stay below camera height',()=>{
  const world=new FlyoverWorld();
  const size=world.spriteSize({size:.4},.8,2,.55);
  assert.ok(size<.4);
  assert.ok(size*.8*2*.55<=world.groundRise()*.55+1e-9);
});

test('stars respond to camera turns and lateral movement',()=>{
  const world=new FlyoverWorld(),star={azimuth:0,elevation:.15};
  const before=world.projectStar(star,1000,700);
  world.bank=1;
  const turned=world.projectStar(star,1000,700);
  assert.ok(turned.x<before.x);
  world.bank=0; world.lateral=1;
  assert.ok(world.projectStar(star,1000,700).x<before.x);
});

test('looking up moves the terrain out of view',()=>{
  const world=new FlyoverWorld();
  world.look(0,700);
  for (let i=0;i<400;i++) world.update(.05);
  assert.ok(world.pitch>Math.PI/2-.001);
  for (const u of [0,.5,1]) for (const v of [0,.5,1])
    assert.ok(world.skyRay(u,v).y>0);
  assert.equal(world.pitchPoint(500,500,1000,700),null);
  assert.ok(world.projectStar({azimuth:0,elevation:Math.PI/2},1000,700));
});

test('upward panning is slow and requires holding near the top',()=>{
  const world=new FlyoverWorld();
  world.look(140,700);
  for (let i=0;i<40;i++) world.update(.05);
  assert.equal(world.pitch,0);
  world.look(0,700);
  for (let i=0;i<40;i++) world.update(.05);
  const climbed=world.pitch;
  assert.ok(climbed>0 && climbed<.25);
  world.look(700,700);
  for (let i=0;i<20;i++) world.update(.05);
  assert.equal(world.pitch,0);
});

test('the sky reaches full night only when looking straight up',()=>{
  const world=new FlyoverWorld();
  assert.equal(world.nightAmount(),0);
  world.pitch=Math.PI/4;
  assert.ok(world.nightAmount()>0 && world.nightAmount()<1);
  assert.equal(world.starWhiteness(),1);
  world.pitch=Math.PI/2;
  assert.equal(world.nightAmount(),1);
});


test('long sideways flights recenter and retain scenery',()=>{
  const world=new FlyoverWorld();
  world.steer(1000,1000);
  for (let i=0;i<1800;i++) world.update(.05);
  assert.ok(Math.abs(world.camera)<=12);
  assert.ok(world.hills.length>10);
  assert.equal(world.isComplete(),false);
  world.steer(0,1000);
  for (let i=0;i<1800;i++) world.update(.05);
  assert.ok(Math.abs(world.camera)<=12);
  assert.ok(world.hills.length>10);
});
