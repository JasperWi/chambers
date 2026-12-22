import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, nodes, connections, transition } from './src/engine.js';
import { TraceWorld, EXCITEMENT_WINDOW, BACKGROUND_LIMIT, ARROW_DOTS, CoverageGrid } from './src/traceWorld.js';
import { SplatterWalker } from './src/splatterWalker.js';
import { DefenseFlock, WallField, flockSpeed } from './src/defenseFlock.js';
import { Follower, directionFor, spriteGroups, textureEllipse, overlaps } from './src/follower.js';

function assembledWorld() {
  const world = new TraceWorld(1000,700);
  world.setPressed(true);
  for (let i=0;i<1200;i++) {
    world.time+=1/30;
    world.updateDrifters(1/30);
    world.updateAssembly(1/30);
  }
  assert.ok(world.arrows.every(a=>a.ready));
  return world;
}
function passArrow(world, arrow) {
  let complete=false;
  for (const t of [0,.35,.7,1]) {
    const p=world.sample(arrow.start+t*world.arrowLength);
    complete=world.tracePoint(p) || complete;
  }
  return complete;
}
test('arrows form only while held and dissolve immediately on release',()=>{
  const world=new TraceWorld(1000,700);
  world.updateAssembly(.1);
  assert.ok(world.arrows.every(a=>a.dots.length===0));
  world.setPressed(true);
  world.updateAssembly(.1);
  assert.ok(world.arrows.some(a=>a.dots.length>0));
  world.setPressed(false);
  assert.ok(world.arrows.every(a=>!a.ready && a.dots.length===0 && !a.excited));
  world.updateAssembly(.1);
  assert.ok(world.arrows.every(a=>a.dots.length===0));
  world.setPressed(true);
  world.updateAssembly(.1);
  assert.ok(world.arrows.some(a=>a.dots.length>0));
});

test('Arrow Trace leads to Labyrinth Run and can be replayed', () => {
  assert.equal(nodes[initial().node].name,'Arrow Trace');
  const end=transition(initial(),{type:'complete'});
  assert.equal(nodes[end.node].kind,'labyrinth');
  const replay=transition(end,{type:'jump',node:'arrow-trace'});
  assert.equal(replay.node,'arrow-trace');
  assert.ok(replay.runId>0);
});
test('all connections point to registered stages', () => {
  for (const ports of Object.values(connections)) for (const next of Object.values(ports)) assert.ok(nodes[next]);
});
test('only passed arrows excite, and all active arrows must be passed', () => {
  const world=assembledWorld();
  assert.equal(world.arrowPoints(world.arrows[0]).length,ARROW_DOTS);
  assert.equal(passArrow(world,world.arrows[0]),false);
  assert.equal(world.arrows[0].excited,true);
  assert.ok(world.arrows.slice(1).every(a=>!a.excited));
  let complete=false;
  for (const arrow of world.arrows.slice(1)) complete=passArrow(world,arrow) || complete;
  assert.ok(complete);
  assert.ok(world.arrows.every(a=>a.excited));
});
test('the chain resets after two seconds without a pass', () => {
  const world=assembledWorld();
  passArrow(world,world.arrows[0]);
  world.time+=EXCITEMENT_WINDOW+.01;
  world.checkExcitementTimeout();
  assert.equal(world.progress,0);
  assert.equal(world.target,null);
  assert.ok(world.arrows.every(a=>!a.excited));
});
test('world releases old dots into the flock', () => {
  const world=new TraceWorld(900,600);
  const old=world.arrows[0].id;
  for (let i=0;i<1200;i++) world.update(.05);
  assert.ok(world.arrows[0].id>old);
  assert.ok(world.background.length<=BACKGROUND_LIMIT);
});


test('coverage penalizes crossed cells and clears for a new pass', () => {
  const grid=new CoverageGrid(200,200);
  grid.markSegment({x:5,y:5},{x:95,y:5});
  assert.equal(grid.count,10);
  assert.ok(grid.loss(45,5)>grid.loss(145,145));
  grid.clear();
  assert.equal(grid.count,0);
  assert.equal(grid.loss(45,5),0);
});


test('forming arrows can excite without blocking completion', () => {
  const world=assembledWorld();
  const first=world.arrows[0];
  for (const a of world.arrows) a.ready=false;
  assert.equal(passArrow(world,first),false);
  assert.equal(first.excited,true);
  first.ready=true;
  assert.equal(world.isComplete(),true);
  assert.ok(world.arrows.slice(1).every(a=>!a.excited));
});

test('the pointer pushes nearby background dots away', () => {
  const world=new TraceWorld(1000,700);
  world.arrows=[];
  const dot=world.makeDrifter({x:530,y:350,vx:0,vy:0,direction:0});
  world.background=[dot];
  world.pointer={x:500,y:350};
  world.updateDrifters(.05);
  const pushed=dot.vx;
  dot.x=530; dot.y=350; dot.vx=0; dot.vy=0; dot.direction=0;
  world.pointer=null;
  world.updateDrifters(.05);
  assert.ok(pushed>dot.vx);
});


test('splatter moves nearby with a brief fade overlap', () => {
  const walker=new SplatterWalker(1000,700);
  walker.update(walker.duration-walker.overlap);
  assert.equal(walker.particles.length,2);
  assert.ok(walker.opacity(walker.particles[0])<.4);
  assert.equal(walker.opacity(walker.particles[1]),0);
  walker.update(walker.overlap+.01);
  assert.equal(walker.particles.length,1);
});


test('character directions and sprite frames follow the cursor', () => {
  assert.equal(directionFor(1,-1),'NE');
  assert.equal(directionFor(-1,0),'W');
  const {groups,fallback}=spriteGroups(['dir_character_N_B_1.png','dir_character_N_A_1.png','dir_character_XX_ABC_1.png']);
  assert.deepEqual(groups.N.map(f=>f.frame),['A','B']);
  assert.equal(fallback.length,1);
});
test('ellipse collisions block movement through obstacles', () => {
  const player=new Follower(400,300);
  const obstacle=textureEllipse(player.x+30,player.y,20);
  player.aim(player.x+100,player.y);
  for (let i=0;i<30;i++) {
    player.update(.03,[obstacle]);
    assert.equal(overlaps(player.shape(),obstacle),false);
  }
});


test('single-file defense is tangent to the player and dissolves when overtaken', () => {
  const flock=new DefenseFlock(), player={x:100,y:300}, blood={x:600,y:300};
  const line={x:200,y:300,angle:Math.PI/2,members:[{dot:{x:200,y:300},k:0}]};
  const a=flock.point(line,0), b=flock.point(line,1);
  assert.ok(Math.abs(b.x-a.x)<1e-8); assert.ok(b.y>a.y);
  flock.lines=[line]; flock.membership.set(line.members[0].dot,line);
  flock.update(12,[],player,{x:130,y:300},800,600);
  assert.equal(flock.lines.length,0);
  assert.equal(flock.membership.size,0);
});
test('blood speeds up near the player and freezes beyond 600 pixels', () => {
  const close=new SplatterWalker(1600,1000), far=new SplatterWalker(1600,1000);
  far.particles[0].age=.8;
  for (let i=0;i<20;i++) {
    close.update(.02,{x:800,y:500});
    far.update(.02,{x:0,y:0});
  }
  assert.ok(close.particles[0].age>.4);
  assert.equal(far.particles[0].age,.8);
  assert.equal(far.particles.length,1);
});

test('incoming dots reach the line before locking and members stay fixed', () => {
  const flock=new DefenseFlock(), player={x:100,y:300}, blood={x:600,y:300};
  const seed={x:200,y:300,locked:true,direction:0,vx:0,vy:0};
  const dot={x:220,y:320,locked:false,inTransit:true,vx:0,vy:0};
  const line={x:200,y:300,angle:Math.PI/2,members:[{dot:seed,k:0}]};
  flock.lines=[line]; flock.membership.set(seed,line);
  flock.incoming.set(dot,{line,k:1}); flock.refresh=Infinity;
  flock.update(.01,[seed,dot],player,blood,800,600);
  assert.equal(dot.locked,false);
  for (let i=0;i<200;i++) flock.update(.03,[seed,dot],player,blood,800,600);
  assert.equal(dot.locked,true);
  assert.deepEqual([seed.x,seed.y],[200,300]);
  const target=flock.point(line,1);
  assert.ok(Math.hypot(dot.x-target.x,dot.y-target.y)<1e-8);
});

test('nearby wall ends merge without moving existing members', () => {
  const flock=new DefenseFlock();
  const a={x:200,y:300,locked:true}, b={x:206,y:300,locked:true};
  const left={x:200,y:300,angle:0,members:[{dot:a,k:0}]};
  const right={x:206,y:300,angle:0,members:[{dot:b,k:0}]};
  flock.lines=[left,right]; flock.membership.set(a,left); flock.membership.set(b,right);
  flock.mergeNearby();
  assert.equal(flock.lines.length,1);
  assert.equal(flock.lines[0].members.length,2);
  assert.deepEqual([a.x,b.x],[200,206]);
});
test('wall dissolves when its closest member is farther from blood than the player', () => {
  const flock=new DefenseFlock(), player={x:100,y:300}, blood={x:300,y:300};
  const dots=[{x:80,y:300,locked:true,direction:0},{x:90,y:300,locked:true,direction:0}];
  const line={x:80,y:300,angle:0,members:dots.map((dot,k)=>({dot,k}))};
  flock.lines=[line]; dots.forEach(d=>flock.membership.set(d,line));
  flock.update(40,[],player,blood,800,600);
  assert.equal(flock.lines.length,0);
  assert.ok(dots.every(d=>!d.locked));
});


test('free dots are attracted toward occupied wall cells', () => {
  const field=new WallField();
  field.rebuild(.1,[{members:[{dot:{x:700,y:350}}]}],1000,700);
  const force=field.force({x:100,y:350},1000,700);
  assert.ok(force.x>0);
});



test('idle dots prefer the blood-facing side of a wall', () => {
  const field=new WallField();
  field.rebuild(.1,[{members:[{dot:{x:500,y:350}}]}],1000,700);
  const force=field.force({x:510,y:350},1000,700,{x:800,y:350});
  assert.ok(force.x>0);
});

test('blood finishes its current hop before freezing outside the radius', () => {
  const walker=new SplatterWalker(1600,1000);
  walker.particles[0].age=walker.duration-.5;
  for (let i=0;i<100;i++) walker.update(.02,{x:0,y:0});
  assert.equal(walker.particles.length,1);
  assert.ok(walker.particles[0].age>=.35);
  const position=[walker.particles[0].x,walker.particles[0].y];
  const age=walker.particles[0].age;
  for (let i=0;i<100;i++) walker.update(.02,{x:0,y:0});
  assert.deepEqual([walker.particles[0].x,walker.particles[0].y],position);
  assert.equal(walker.particles[0].age,age);
});


test('flock always moves and accelerates near blood', () => {
  assert.equal(flockSpeed(900),1);
  assert.equal(flockSpeed(600),1);
  assert.ok(flockSpeed(100)>flockSpeed(400));
  assert.equal(flockSpeed(0),4);
});

test('blood attraction grows as the player approaches', () => {
  function pull(player) {
    const flock=new DefenseFlock(); flock.refresh=Infinity;
    const dot={x:300,y:300,vx:0,vy:0};
    flock.update(.01,[dot],player,{x:600,y:300},1000,700);
    return dot.vx;
  }
  assert.ok(pull({x:500,y:300})>pull({x:0,y:0}));
});

test('blood repulsion is gentle and does not impose a hard boundary', () => {
  const flock=new DefenseFlock(); flock.refresh=Infinity;
  const dot={x:590,y:300,vx:0,vy:0};
  flock.update(.01,[dot],{x:0,y:0},{x:600,y:300},1000,700);
  assert.ok(dot.vx<0 && Math.abs(dot.vx)<1);
  assert.equal(dot.x,590);
});

test('wall seeds favor the corridor between player and blood',()=>{
  const flock=new DefenseFlock(),player={x:100,y:300},blood={x:400,y:300};
  assert.ok(flock.formationWeight({x:250,y:300},player,blood,400)>
    flock.formationWeight({x:250,y:390},player,blood,400));
  assert.equal(flock.formationWeight({x:450,y:300},player,blood,400),0);
});

test('wall quarters dissolve one at a time every eight seconds', () => {
  const flock=new DefenseFlock(); flock.refresh=Infinity;
  const dots=Array.from({length:8},(_,k)=>({x:80+k,y:300,locked:true,direction:0}));
  const line={x:80,y:300,angle:0,members:dots.map((dot,k)=>({dot,k}))};
  flock.lines=[line]; dots.forEach(d=>flock.membership.set(d,line));
  flock.update(7.9,[],{x:100,y:300},{x:300,y:300},800,600);
  assert.equal(line.members.length,8);
  flock.update(.1,[],{x:100,y:300},{x:300,y:300},800,600);
  assert.equal(line.members.length,6);
  assert.equal(dots[0].locked,false);
  assert.equal(dots[7].locked,true);
});



test('each wall keeps its own quarter-check timer', () => {
  const flock=new DefenseFlock(), player={x:100,y:300}, blood={x:300,y:300};
  const makeLine=x=>({x,y:300,angle:0,members:[{dot:{x,y:300,locked:true,direction:0},k:0}]});
  const first=makeLine(80), second=makeLine(80);
  flock.checkQuarters(first,8,player,blood);
  flock.checkQuarters(second,2,player,blood);
  assert.equal(first.members.length,0);
  assert.equal(second.members.length,1);
});
