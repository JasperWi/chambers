import { mazeBarriers, wallDistance, keepClearOfWalls } from './mazeBarriers.js';
import { mazeVisibility } from './inwardMaze.js';
const STEP=.25;
const random=(a,b)=>a+Math.random()*(b-a);
export function burnSampleSpacing(distance) {
  return STEP*Math.max(.18,Math.min(1,distance/25));
}
function distanceToSegment(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}

export class BurnTrail {
  constructor(width,height) {
    this.source={x:width-Math.max(9,width*.012),y:height/2};
    this.sourceImage=1+Math.floor(Math.random()*81);
    this.sourceMarks=Array.from({length:5},(_,i)=>({
      image:i===0 ? this.sourceImage : 1+Math.floor(Math.random()*81),
      angle:i===0 ? 0 : random(0,Math.PI*2),scale:i===0 ? 1 : random(.8,1.05),
      dx:i===0 ? 0 : random(-4,4),dy:i===0 ? 0 : random(-4,4)
    }));
    this.state='idle'; this.marks=[]; this.last=null; this.paintPoint=null; this.fade=0; this.stampTime=0;
  }
  touchesLine(p,world) {
    if (world.centerWall && distanceToSegment(p,...world.centerWall)<=4) return true;
    if (p.x<0 || p.x>world.rightEdge+3) return false;
    for (const l of world.lines) {
      if (l.detached || l.age<=0 || mazeVisibility(l,world)<.15) continue;
      if (Math.abs(p.y-l.y)<=4 && p.x>=l.x-18 && p.x<=l.x+18) return true;
    }
    for (const l of world.links) {
      if (!l.detached && l.age>0 && mazeVisibility(world.anchorPosition(l.from),world)>=.15 && distanceToSegment(p,world.anchorPosition(l.from),world.anchorPosition(l.to))<=3) return true;
    }
    for (const b of world.bends) {
      if (!b.detached && b.age>0 && mazeVisibility(world.tip(b.anchor,-1),world)>=.15 && distanceToSegment(p,world.tip(b.anchor,-1),world.tip(b.stroke,1))<=3) return true;
    }
    return false;
  }
  fail() {
    if (this.state==='drawing') { this.state='fading'; this.fade=1; this.last=null; this.paintPoint=null; }
  }
  exitAt(world) {
    if (this.state!=='drawing' || !this.paintPoint || !world.exits) return null;
    for (const [port,p] of Object.entries(world.exits))
      if (Math.hypot(this.paintPoint.x-p.x,this.paintPoint.y-p.y)<=14) return port;
    return null;
  }
  add(p) {
    if (this.marks.length>=10000) return;
    this.marks.push({...p,image:1+Math.floor(Math.random()*81),angle:random(0,Math.PI*2),
      scale:random(.65,1)});
  }
  discardPainted(count) { this.marks.splice(0,count); }
  move(x,y,world) {
    const p={x,y};
    if (this.state==='idle') {
      if (Math.hypot(x-this.source.x,y-this.source.y)>20) return;
      this.state='drawing'; this.last=p; this.stampTime=0;
      this.paintPoint=keepClearOfWalls(p,mazeBarriers(world));
      this.marks.push({...this.source,source:true,angle:0,scale:1});
      this.add(this.paintPoint);
      if (this.touchesLine(p,world)) this.fail();
      return;
    }
    if (this.state!=='drawing') return;
    const a=this.last,dx=x-a.x,dy=y-a.y,length=Math.hypot(dx,dy);
    if (!length) return;
    const walls=mazeBarriers(world);
    for (let traveled=0;traveled<length;) {
      const current={x:a.x+dx*traveled/length,y:a.y+dy*traveled/length};
      traveled=Math.min(length,traveled+burnSampleSpacing(wallDistance(current,walls)));
      const sample={x:a.x+dx*traveled/length,y:a.y+dy*traveled/length};
      if (this.touchesLine(sample,world)) { this.fail(); return; }
      this.paintPoint=keepClearOfWalls(sample,walls,this.paintPoint||this.last);
      this.add(this.paintPoint); this.last=sample;
    }
  }
  update(dt,world) {
    if (this.state==='drawing' && this.last && this.touchesLine(this.last,world)) this.fail();
    if (this.state==='drawing' && this.last) {
      const walls=mazeBarriers(world);
      this.paintPoint=keepClearOfWalls(this.last,walls,this.paintPoint||this.last);
      // The ink keeps burning beneath a stationary cursor as the cached trail scrolls.
      this.stampTime+=dt;
      const spacing=burnSampleSpacing(wallDistance(this.paintPoint,walls));
      const interval=(spacing/STEP)/120;
      while (this.stampTime>=interval) { this.add(this.paintPoint); this.stampTime-=interval; }
    }
    if (this.state==='fading') {
      this.fade=Math.max(0,this.fade-dt*1.35);
      if (!this.fade) { this.state='idle'; this.marks=[]; }
    }
  }
}
