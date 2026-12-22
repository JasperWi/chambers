import test from 'node:test';
import assert from 'node:assert/strict';
import { pointSegmentDistance, mazeBarriers, clipStampToWalls, wallGap, wallDistance, safeInkScale } from './src/mazeBarriers.js';

test('barriers include strokes and visible connectors',()=>{
  const world={lines:[{x:50,y:20,age:1,detached:false}],links:[{age:1,from:{},to:{}}],bends:[],
    anchorPosition:()=>({x:10,y:10})};
  const walls=mazeBarriers(world);
  assert.equal(walls.length,2);
  assert.equal(pointSegmentDistance({x:50,y:25},...walls[0]),5);
});

test('nearby stamps are clipped to their own side of a wall',()=>{
  const paths=[];
  const ctx={beginPath(){},moveTo(x,y){paths.push([x,y]);},lineTo(x,y){paths.push([x,y]);},closePath(){},clip(){}};
  clipStampToWalls(ctx,{x:10,y:3},8,[[{x:0,y:0},{x:20,y:0}]],0,100);
  assert.equal(paths.length,4);
  assert.ok(paths.every(([,y])=>y>=0));
});

test('wall clearance varies smoothly within five pixels',()=>{
  const gaps=Array.from({length:100},(_,i)=>wallGap(42,i/4));
  assert.ok(gaps.every(g=>g>=0 && g<=5));
  assert.ok(Math.max(...gaps)-Math.min(...gaps)>1);
  for (let i=1;i<gaps.length;i++) assert.ok(Math.abs(gaps[i]-gaps[i-1])<.6);
});

test('ink shrinks near walls and grows when there is room',()=>{
  const walls=[[{x:0,y:0},{x:30,y:0}]];
  assert.equal(wallDistance({x:10,y:7},walls),5);
  assert.equal(safeInkScale(20,1),0);
  assert.equal(safeInkScale(20,11),.5);
  assert.equal(safeInkScale(20,Infinity),1.2);
});
