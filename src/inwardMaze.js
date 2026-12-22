const TAU=Math.PI*2;
const random=(a,b)=>a+Math.random()*(b-a);
export const ROW_COUNT=16;
const WIDTH=32,OVERLAP=1.5;

export function mazeVisibility(point,world) {
  if (!world.exits) return 1;
  const distance=Math.min(...Object.values(world.exits).map(exit=>Math.hypot((point.x-exit.x)/2,point.y-exit.y)));
  const t=Math.max(0,Math.min(1,(distance-42)/78));
  return t*t*(3-2*t);
}

export class InwardMazeWorld {
  constructor(width,height,{seeded=true}={}) {
    this.w=width; this.h=height; this.unit=Math.min(width,height);
    this.leftMargin=Math.min(72,width*.04+Math.min(18,width*.025));
    this.rightMargin=Math.min(48,width*.04)*.75;
    this.rightEdge=width-this.rightMargin;
    this.exits={top:{x:10,y:14},bottom:{x:10,y:height-14}};
    this.time=0; this.hasSplit=false; this.hasFilled=false;
    this.motion=this.createMotion();
    this.lines=[]; this.rows=[]; this.links=[]; this.bends=[];
    this.replaceIn=random(.7,1.5); this.linkIn=random(.75,1.45); this.bendIn=random(.02,.045);
    const margin=Math.min(1,height/8);
    for (let i=0;i<ROW_COUNT;i++) {
      const y=margin+(height-2*margin)*i/(ROW_COUNT-1);
      const boundary=i===0 || i===ROW_COUNT-1;
      const row={y,boundary,motion:this.motion,tail:null,skipIn:Math.floor(random(3,10))};
      this.rows.push(row);
      let x=this.spawnX(row);
      const end=boundary ? this.rightEdge+WIDTH : this.leftMargin+(this.rightEdge-this.leftMargin)*random(.75,.85);
      while (x<end) {
        const stroke=this.makeLine(row,x);
        stroke.splitAt=end; this.lines.push(stroke);
        if (!row.tail) row.tail=stroke;
      if (!seeded) break;
        x+=WIDTH-OVERLAP;
      }
    }
  }
  createMotion() {
    return {speed:this.unit*random(.010,.015),phase:random(0,TAU),phase2:random(0,TAU),
      frequency:random(.16,.38),frequency2:random(.45,.8)};
  }
  motionDistance(m,from,to) {
    const wave=(f,p)=>(Math.cos(from*f+p)-Math.cos(to*f+p))/f;
    return m.speed*((to-from)+.38*wave(m.frequency,m.phase)+.14*wave(m.frequency2,m.phase2));
  }
  makeLine(row,x=this.leftMargin-WIDTH/2) {
    return {x,y:row.y,motion:row.motion,image:1+Math.floor(Math.random()*20),age:0,
      splitAt:row.boundary ? Infinity : this.leftMargin+(this.rightEdge-this.leftMargin)*random(.75,.85),detached:false};
  }
  spawnX(row) { return -WIDTH*2; }
  position(stroke) { return {x:stroke.x,y:stroke.y,angle:0}; }
  tip(stroke,side) { return {x:stroke.x+side*WIDTH/2,y:stroke.y}; }
  anchorPosition(anchor) { return {x:anchor.stroke.x+anchor.offset*WIDTH/2,y:anchor.stroke.y}; }
  detachConnector(connector,a,b) {
    connector.detached=true;
    connector.flight={x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:Math.hypot(b.x-a.x,b.y-a.y),
      angle:Math.atan2(b.y-a.y,b.x-a.x),vx:this.unit*random(.38,.62),
      vy:this.unit*random(-.12,.12),spin:random(.6,1.6)*(Math.random()<.5 ? -1 : 1)};
  }
  updateFlight(f,dt) { f.x+=f.vx*dt; f.y+=f.vy*dt; f.angle+=f.spin*dt; }
  startLive() {
    this.warmingUp=false;
    for (const line of this.lines) {
      if (!line.detached && Number.isFinite(line.splitAt) && line.x>=line.splitAt)
        line.splitAt=line.x+random(1,32);
    }
  }
  availableY(nearY=null) {
    const margin=Math.min(8,this.h/8),space=Math.max(8,Math.min(18,this.h/ROW_COUNT*.4));
    const occupied=[...this.rows.map(r=>r.y),...this.lines.filter(l=>!l.detached && l.x-WIDTH/2<WIDTH*3).map(l=>l.y)]
      .sort((a,b)=>a-b);
    const gaps=[];
    for (let i=1;i<occupied.length;i++) if (occupied[i]-occupied[i-1]>space*2)
      gaps.push([occupied[i-1]+space,occupied[i]-space]);
    if (!gaps.length) return null;
    const choices=nearY===null ? gaps : gaps.map(([lo,hi])=>[Math.max(lo,nearY-WIDTH*1.1),Math.min(hi,nearY+WIDTH*1.1)])
      .filter(([lo,hi])=>hi>lo);
    if (!choices.length) return null;
    // Favor the widest open spaces so rows do not accumulate near the edges.
    const weights=choices.map(([lo,hi])=>(hi-lo)**3);
    let pick=Math.random()*weights.reduce((a,b)=>a+b,0),index=0;
    while (index<choices.length-1 && pick>weights[index]) { pick-=weights[index]; index++; }
    const [lo,hi]=choices[index];
    return Math.max(margin,Math.min(this.h-margin,random(lo,hi)));
  }
  append(row) {
    let x=row.tail && !row.tail.detached ? row.tail.x-WIDTH+OVERLAP : this.spawnX(row);
    if (!row.boundary && row.tail && !row.tail.detached && row.tail.age>=0) {
      row.skipIn=(row.skipIn ?? 5)-1;
      if (row.skipIn<=0) {
        // Leave exactly one empty segment, then continue the same row.
        x-=WIDTH-OVERLAP;
        row.skipIn=Math.floor(random(4,11));
      }
    }
    const stroke=this.makeLine(row,x);
    this.lines.push(stroke); row.tail=stroke;
  }
  hasNearbyConnector(x,top,bottom) {
    const overlaps=(a,b)=>Math.max(top,Math.min(a,b))<Math.min(bottom,Math.max(a,b));
    for (const link of this.links) {
      if (link.detached) continue;
      const a=this.anchorPosition(link.from),b=this.anchorPosition(link.to);
      if (Math.abs(a.x-x)<110 && overlaps(a.y,b.y)) return true;
    }
    for (const bend of this.bends) {
      if (bend.detached) continue;
      const a=this.tip(bend.anchor,-1),b=this.tip(bend.stroke,1);
      if (Math.abs(a.x-x)<110 && overlaps(a.y,b.y)) return true;
    }
    return false;
  }
  validLinkSpan(a,b) {
    // Missing strokes near the right edge can leave a screen-height gap.
    // A normal join may span at most roughly two original row spacings.
    return Math.abs(a.y-b.y)<=Math.max(12,(this.h-2)/(ROW_COUNT-1)*1.8);
  }
  spawnLink() {
    // New vertical joins originate only in the left-hand spawning area.
    const spawnRight=Math.min(this.rightEdge,this.leftMargin+WIDTH*2);
    for (let attempt=0;attempt<8;attempt++) {
      const x=random(0,spawnRight);
      const crossing=this.lines.filter(l=>!l.detached && l.age>=0 && Math.abs(l.x-x)<WIDTH/2 &&
        mazeVisibility(l,this)>=.15).sort((a,b)=>a.y-b.y);
      const pairs=[];
      for (let i=1;i<crossing.length;i++) {
        const a=crossing[i-1],b=crossing[i];
        if (a.y===b.y || !this.validLinkSpan(a,b) || this.hasNearbyConnector(x,a.y,b.y)) continue;
        pairs.push([a,b]);
      }
      if (!pairs.length) continue;
      const [a,b]=pairs[Math.floor(Math.random()*pairs.length)];
      this.links.push({from:{stroke:a,offset:(x-a.x)/(WIDTH/2)},to:{stroke:b,offset:(x-b.x)/(WIDTH/2)},
        age:0,image:1+Math.floor(Math.random()*20)});
      return true;
    }
    return false;
  }
  spawnBend() {
    const rows=this.rows.filter(r=>{
      const start=this.spawnX(r)+WIDTH/2;
      return !r.boundary && r.tail && !r.tail.detached && r.tail.age>=0 &&
        r.tail.x-WIDTH/2>=start+1 && r.tail.x-WIDTH/2<=start+WIDTH*.32;
    });
    if (!rows.length) return false;
    // Try every eligible active tip, starting at a random one.
    const start=Math.floor(Math.random()*rows.length);
    for (let i=0;i<rows.length;i++) {
      const row=rows[(start+i)%rows.length];
      const y=this.availableY(row.y);
      if (y===null) continue;
      const oldY=row.y;
      if (!this.turnRow(row,y)) continue;
      // Some lanes wander back after a short run, using another vertical join.
      row.returnTurn=Math.random()<.65 ? {y:oldY,wait:random(1.2,3.8),tries:0} : null;
      return true;
    }
    return false;
  }
  turnRow(row,y) {
    const anchor=row.tail;
    if (!anchor || anchor.detached || anchor.age<0 || row.boundary) return false;
    const tip=this.tip(anchor,-1);
    // Keep the new vertical clear of intervening horizontal strokes.
    if (this.lines.some(l=>!l.detached && l.y>Math.min(y,row.y) && l.y<Math.max(y,row.y) &&
      Math.abs(l.x-tip.x)<WIDTH/2)) return false;
    row.y=y;
    const stroke=this.makeLine(row,tip.x-WIDTH/2);
    // Replenishment waits for the vertical to reach the new lane.
    stroke.age=-.65; this.lines.push(stroke); row.tail=stroke;
    this.bends.push({anchor,stroke,age:0,image:1+Math.floor(Math.random()*20)});
    return true;
  }
  crowdedRow() {
    const candidates=this.rows.filter(row=>!row.boundary);
    if (!candidates.length) return null;
    const weights=candidates.map(row=>{
      const nearest=Math.min(...this.rows.filter(other=>other!==row).map(other=>Math.abs(other.y-row.y)));
      return 1/Math.max(4,nearest)**3;
    });
    let pick=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;
    while (i<weights.length-1 && pick>weights[i]) { pick-=weights[i]; i++; }
    return candidates[i];
  }
  update(dt) {
    const previous=this.time; this.time+=dt;
    const distance=this.motionDistance(this.motion,previous,this.time);
    for (const line of this.lines) {
      line.age+=dt;
      if (line.detached) {
        line.x+=line.vx*dt;
        line.spinAngle+=line.spinRate*dt;
        continue;
      }
      line.x+=distance;
      // Begin settling before the leading edge reaches the boundary.
      if (line.x+WIDTH/2>=this.rightEdge*.72) this.hasFilled=true;
      if (!this.warmingUp && line.x>=line.splitAt) {
        line.detached=true; this.hasSplit=true;
        line.vx=this.unit*random(.38,.62);
        line.spinAngle=0; line.spinRate=random(.6,1.6)*(Math.random()<.5 ? -1 : 1);
      }
    }
    for (const row of this.rows) {
      if (!row.tail || row.tail.detached) this.append(row);
      if (row.tail.age<0) continue;
      if (row.returnTurn) {
        row.returnTurn.wait-=dt;
        if (row.returnTurn.wait<=0) {
          if (this.turnRow(row,row.returnTurn.y)) { row.returnTurn=null; continue; }
          if (++row.returnTurn.tries>12) row.returnTurn=null;
          else row.returnTurn.wait=.25;
        }
      }
      // Leave a short window for a perpendicular lane change at the left tip.
      const start=this.spawnX(row)+WIDTH/2;
      while (row.tail.x-WIDTH/2>=start+WIDTH*.32) this.append(row);
    }
    this.replaceIn-=dt;
    while (this.replaceIn<=0) {
      const y=this.availableY(),row=this.crowdedRow();
      if (y!==null && row) {
        row.y=y; row.motion=this.motion; row.tail=null; row.returnTurn=null; this.append(row);
      }
      this.replaceIn+=random(.7,1.5);
    }
    for (const link of this.links) {
      link.age+=dt;
      if (link.detached) { this.updateFlight(link.flight,dt); continue; }
      const a=this.anchorPosition(link.from),b=this.anchorPosition(link.to);
      if (!this.validLinkSpan(a,b)) { link.invalid=true; continue; }
      if (!this.warmingUp && (a.x>=this.rightEdge*.8 || link.from.stroke.detached || link.to.stroke.detached))
        this.detachConnector(link,a,b);
    }
    for (const bend of this.bends) {
      bend.age+=dt;
      if (bend.detached) { this.updateFlight(bend.flight,dt); continue; }
      const a=this.tip(bend.anchor,-1),b=this.tip(bend.stroke,1);
      if (!this.warmingUp && (a.x>=this.rightEdge*.8 || bend.anchor.detached || bend.stroke.detached))
        this.detachConnector(bend,a,b);
    }
    this.linkIn-=dt;
    while (this.linkIn<=0) { if (Math.random()<.90) this.spawnLink(); this.linkIn+=random(.75,1.45); }
    this.bendIn-=dt;
    while (this.bendIn<=0) { this.spawnBend(); this.bendIn+=random(.02,.045); }
    this.lines=this.lines.filter(l=>l.x-(l.detached ? WIDTH*.72 : WIDTH/2)<this.rightEdge);
    const visible=new Set(this.lines);
    this.links=this.links.filter(l=>!l.invalid && (l.detached ? l.flight.x<this.rightEdge+l.flight.length : [l.from.stroke,l.to.stroke].every(s=>visible.has(s))));
    this.bends=this.bends.filter(b=>b.detached ? b.flight.x<this.rightEdge+b.flight.length : [b.anchor,b.stroke].every(s=>visible.has(s)));
  }
}
