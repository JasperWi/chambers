import test from 'node:test';
import assert from 'node:assert/strict';
import { InwardMazeWorld, ROW_COUNT, mazeVisibility } from './src/inwardMaze.js';
import { nodes, connections } from './src/engine.js';
import { saveMazeDeparture, takeMazeDeparture, departingPosition } from './src/mazeTransition.js';

test('horizontal maze follows the chase stage',()=>{
  assert.equal(connections['labyrinth-run'].solved,'inward-maze');
  assert.equal(nodes['inward-maze'].kind,'inward');
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  assert.equal(world.rows.length,ROW_COUNT);
  for (const row of world.rows) {
    const strokes=world.lines.filter(stroke=>stroke.y===row.y);
    assert.equal(strokes.length,1);
    assert.equal(strokes[0].x,world.spawnX(row));
  }
});

test('all rows replenish offscreen with identical spawning rules',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  for (const row of world.rows) {
    assert.ok(world.spawnX(row)+16<0);
    row.tail.x=world.spawnX(row)+48;
  }
  world.update(0);
  for (const row of world.rows) assert.ok(row.tail.x<0);
});

test('corner exits fade the shared maze only near the flames',()=>{
  const world=new InwardMazeWorld(1000,700);
  assert.equal(mazeVisibility(world.exits.top,world),0);
  assert.equal(mazeVisibility(world.exits.bottom,world),0);
  assert.equal(mazeVisibility({x:200,y:350},world),1);
  const halfway=mazeVisibility({x:110,y:14},world);
  assert.ok(halfway>0 && halfway<1);
});

test('boundary lanes reach the top and bottom screen edges',()=>{
  const world=new InwardMazeWorld(1000,700);
  assert.ok(world.rows[0].y<=1);
  assert.ok(world.rows.at(-1).y>=world.h-1);
  assert.ok(world.rows[0].boundary && world.rows.at(-1).boundary);
});

test('strokes move right without changing height and stay joined in a lane',()=>{
  const world=new InwardMazeWorld(1000,700);
  const row=world.rows[4],a=row.tail,b=world.lines.find(l=>l.y===row.y && l.x>a.x);
  const gap=b.x-a.x,y=a.y,start=a.x;
  world.update(2);
  assert.ok(a.x>start);
  assert.equal(a.y,y);
  assert.ok(Math.abs((b.x-a.x)-gap)<1e-8);
  assert.notEqual(world.motionDistance(a.motion,0,1),world.motionDistance(a.motion,10,11));
});

test('active rows can skip one segment and then continue',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const row=world.rows[2],first=row.tail;
  first.age=1; row.skipIn=1;
  world.append(row);
  const afterGap=row.tail;
  assert.ok(Math.abs(first.x-afterGap.x-2*30.5)<1e-8);
  world.append(row);
  assert.ok(Math.abs(afterGap.x-row.tail.x-30.5)<1e-8);
});

test('rightward split starts the live flow',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const stroke=world.rows[3].tail;
  stroke.x=stroke.splitAt;
  world.update(0);
  assert.equal(stroke.detached,true);
  assert.equal(world.hasSplit,true);
  assert.ok(stroke.vx>=world.unit*.38 && stroke.vx<=world.unit*.62);
  assert.ok(Math.abs(stroke.spinRate)>=.6);
  const x=stroke.x,y=stroke.y;
  world.update(.1);
  assert.ok(stroke.x>x);
  assert.equal(stroke.y,y);
  assert.notEqual(stroke.spinAngle,0);
});

test('rightward splits wait until startup has settled',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const stroke=world.rows[3].tail;
  world.warmingUp=true;
  stroke.x=stroke.splitAt+1;
  world.update(0);
  assert.equal(stroke.detached,false);
  world.startLive();
  assert.ok(stroke.splitAt>stroke.x);
  world.update(20);
  assert.equal(stroke.detached,true);
});

test('cross-links stay vertical as all lanes move together',()=>{
  const world=new InwardMazeWorld(1000,700);
  world.update(.9);
  world.spawnLink();
  assert.ok(world.links.length);
  const link=world.links[0],a=world.anchorPosition(link.from),b=world.anchorPosition(link.to);
  assert.ok(Math.abs(a.x-b.x)<1e-8);
  assert.notEqual(a.y,b.y);
  world.update(2);
  const afterA=world.anchorPosition(link.from),afterB=world.anchorPosition(link.to);
  assert.ok(world.links.includes(link));
  assert.ok(afterA.x>a.x);
  assert.ok(Math.abs(afterA.x-afterB.x)<1e-8);
  assert.ok(Math.abs((afterA.x-a.x)-(afterB.x-b.x))<1e-8);
});

test('vertical links detach and continue flying independently',()=>{
  const world=new InwardMazeWorld(1000,700);
  const a={x:world.rightEdge*.81,y:100,detached:false};
  const b={x:a.x,y:150,detached:false};
  const link={from:{stroke:a,offset:0},to:{stroke:b,offset:0},age:1,image:1};
  world.lines=[a,b]; world.rows=[]; world.links=[link]; world.bends=[];
  world.replaceIn=world.linkIn=world.bendIn=100;
  world.update(0);
  assert.equal(link.detached,true);
  const x=link.flight.x,angle=link.flight.angle;
  world.update(.2);
  assert.ok(link.flight.x>x);
  assert.notEqual(link.flight.angle,angle);
});

test('vertical connectors keep space within the same lanes',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const a={x:300,y:100},b={x:300,y:180};
  world.links=[{from:{stroke:a,offset:0},to:{stroke:b,offset:0}}];
  world.bends=[];
  assert.equal(world.hasNearbyConnector(350,120,160),true);
  assert.equal(world.hasNearbyConnector(420,120,160),false);
  assert.equal(world.hasNearbyConnector(350,200,250),false);
});

test('screen-height connectors are rejected',()=>{
  const world=new InwardMazeWorld(1000,700);
  assert.equal(world.validLinkSpan({y:100},{y:150}),true);
  assert.equal(world.validLinkSpan({y:1},{y:699}),false);
});

test('lane change joins the old tip to the new tip without a fork',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const row=world.rows[2],anchor=row.tail;
  anchor.x=world.spawnX(row)+16+21; anchor.age=1;
  world.rows=[row]; world.lines=[anchor];
  world.availableY=()=>row.y+20;
  assert.equal(world.spawnBend(),true);
  const bend=world.bends[0],a=world.tip(bend.anchor,-1),b=world.tip(bend.stroke,1);
  assert.equal(a.x,b.x);
  assert.notEqual(a.y,b.y);
  assert.ok(bend.stroke.age<0);
});

test('live updates can trigger a lane change before replenishing the left tip',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const row=world.rows[2],anchor=row.tail,oldY=row.y;
  anchor.x=world.spawnX(row)+16+21; anchor.age=1;
  world.rows=[row]; world.lines=[anchor];
  world.availableY=()=>oldY+20;
  world.replaceIn=world.linkIn=100; world.bendIn=0;
  world.update(0);
  assert.equal(world.bends.length,1);
  assert.equal(row.y,oldY+20);
  assert.equal(world.tip(anchor,-1).x,world.tip(row.tail,1).x);
});

test('a return turn waits for its vertical join before replenishing',()=>{
  const world=new InwardMazeWorld(1000,700,{seeded:false});
  const row=world.rows[2],originalY=row.y;
  world.rows=[row]; world.lines=[row.tail];
  assert.equal(world.turnRow(row,originalY+30),true);
  const turning=row.tail;
  assert.ok(turning.age<0);
  world.replaceIn=world.linkIn=world.bendIn=100;
  world.update(.2);
  assert.equal(row.tail,turning);
  assert.ok(turning.age<0);
  world.update(.5);
  assert.ok(turning.age>0);
  assert.equal(world.turnRow(row,originalY),true);
  assert.equal(row.y,originalY);
  assert.equal(world.bends.length,2);
});

test('departure preserves dots and sends them beyond the frame',()=>{
  const dot={x:650,y:350,size:5,image:2,phase:0};
  saveMazeDeparture([dot]);
  assert.deepEqual(takeMazeDeparture(),[dot]);
  assert.equal(takeMazeDeparture(),null);
  assert.ok(departingPosition(dot,1,1000,700).x>1000);
});
