const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
const random = (a,b) => a + Math.random() * (b-a);
const TAU = Math.PI * 2;
const GRID = 20;
export const ARROW_DOTS = 16;
export const BACKGROUND_LIMIT = 840;

class DensityGrid {
  constructor(w,h) { this.w=w; this.h=h; this.cells=new Float32Array(GRID*GRID); }
  clear() { this.cells.fill(0); }
  cell(x,y) { return [clamp(Math.floor(x/this.w*GRID),0,GRID-1),clamp(Math.floor(y/this.h*GRID),0,GRID-1)]; }
  add(x,y,weight=1) { const [i,j]=this.cell(x,y); this.cells[j*GRID+i]+=weight; }
  // Smooth neighboring cells so steering does not snap at grid boundaries.
  at(x,y) {
    const [i,j]=this.cell(x,y);
    let sum=0, weight=0;
    for (let b=-1;b<=1;b++) for (let a=-1;a<=1;a++) {
      const u=i+a,v=j+b;
      if (u<0 || v<0 || u>=GRID || v>=GRID) continue;
      const k=(a===0?2:1)*(b===0?2:1);
      sum+=this.cells[v*GRID+u]*k; weight+=k;
    }
    return sum/weight;
  }
}

// Persistent coverage of cells crossed by the moving centerline.
export class CoverageGrid {
  constructor(w,h) {
    this.w=w; this.h=h; this.visited=new Uint8Array(GRID*GRID); this.count=0;
    this.local=new Float32Array(GRID*GRID);
    this.neighbors=new Uint8Array(GRID*GRID);
    for (let y=0;y<GRID;y++) for (let x=0;x<GRID;x++) {
      let n=0;
      for (let j=Math.max(0,y-1);j<=Math.min(GRID-1,y+1);j++)
        for (let i=Math.max(0,x-1);i<=Math.min(GRID-1,x+1);i++) n++;
      this.neighbors[y*GRID+x]=n;
    }
  }
  index(x,y) {
    const i=clamp(Math.floor(x/this.w*GRID),0,GRID-1);
    const j=clamp(Math.floor(y/this.h*GRID),0,GRID-1);
    return j*GRID+i;
  }
  mark(i,j) {
    if (i<0 || j<0 || i>=GRID || j>=GRID || this.visited[j*GRID+i]) return;
    this.visited[j*GRID+i]=1; this.count++;
    for (let y=Math.max(0,j-1);y<=Math.min(GRID-1,j+1);y++)
      for (let x=Math.max(0,i-1);x<=Math.min(GRID-1,i+1);x++) this.local[y*GRID+x]++;
  }
  loss(x,y) {
    const k=this.index(x,y);
    // Penalize a crossed cell and the occupied fraction of its neighborhood.
    return this.visited[k]*1.5 + this.local[k]/this.neighbors[k];
  }
  clear() { this.visited.fill(0); this.local.fill(0); this.count=0; }
  markSegment(a,b) {
    // Traverse every grid boundary crossed by this short path segment.
    const x0=a.x/this.w*GRID,y0=a.y/this.h*GRID;
    const x1=b.x/this.w*GRID,y1=b.y/this.h*GRID;
    let x=clamp(Math.floor(x0),0,GRID-1),y=clamp(Math.floor(y0),0,GRID-1);
    const ex=clamp(Math.floor(x1),0,GRID-1),ey=clamp(Math.floor(y1),0,GRID-1);
    const dx=x1-x0,dy=y1-y0,sx=Math.sign(dx),sy=Math.sign(dy);
    const tx=dx ? Math.abs(1/dx) : Infinity, ty=dy ? Math.abs(1/dy) : Infinity;
    let mx=dx ? ((sx>0?x+1:x)-x0)/dx : Infinity;
    let my=dy ? ((sy>0?y+1:y)-y0)/dy : Infinity;
    this.mark(x,y);
    for (let n=0;n<GRID*2 && (x!==ex || y!==ey);n++) {
      if (Math.abs(mx-my)<1e-9) {
        this.mark(x+sx,y); this.mark(x,y+sy);
        x+=sx; y+=sy; mx+=tx; my+=ty;
      } else if (mx<my) { x+=sx; mx+=tx; }
      else { y+=sy; my+=ty; }
      this.mark(x,y);
    }
  }
}

export const EXCITEMENT_WINDOW = 2;

export class TraceWorld {
  constructor(width,height) {
    this.w = width; this.h = height;
    const short = Math.min(width,height), long = Math.max(width,height);
    this.margin = Math.min(28, short * 0.07);
    this.step = 4;
    this.radius = Math.max(12, short * 0.14);
    this.arrowLength = clamp(long * 0.065, 32, 82);
    this.spacing = this.arrowLength * 2.05;
    this.trailLength = this.spacing * 15.5;
    this.speed = clamp(long * 0.06, 28, 90);
    this.turnLength = long * 0.2;
    this.heading = random(0, TAU);
    this.turn = Math.random() < .5 ? -1 : 1;
    this.turnLeft = this.turnLength;
    this.steering = 0;
    this.path = [{x:width/2,y:height/2,s:0}];
    this.head = 0; this.tail = 0; this.carry = 0;
    this.arrows = []; this.nextStart = 0; this.nextId = 0;
    this.background = [];
    this.time = 0;
    this.progress = 0; this.target = null; this.checkpoint = 0; this.lastExcitedAt = null;
    this.pointer = null; this.pressed=false;
    this.coverage = new CoverageGrid(width,height);
    this.lastCoverageGain = 0;
    this.pathDensity = new DensityGrid(width,height);
    this.dotDensity = new DensityGrid(width,height);
    this.gridStep = 0;
    // Prewarm the path so the first frame already contains the full trail.
    for (let s = 0; s < this.trailLength + this.step; s += this.step) this.advance();
    this.tail = Math.max(0, this.head - this.trailLength);
    // Two jittered particles per cell keep the field evenly populated.
    for (let y=0;y<GRID;y++) for (let x=0;x<GRID;x++) {
      for (let n=0;n<2;n++) {
        const d=this.makeDrifter();
        d.x=(x+random(.1,.9))*width/GRID;
        d.y=(y+random(.1,.9))*height/GRID;
        this.background.push(d);
      }
    }
    this.spawnArrows();
  }

  makeDrifter(point) {
    const a = random(0,TAU), speed = random(8,14);
    return { x:point?.x ?? random(8,this.w-8), y:point?.y ?? random(8,this.h-8),
      vx:point?.vx ?? Math.cos(a)*speed, vy:point?.vy ?? Math.sin(a)*speed,
      size:point?.size ?? random(4,8), image:point?.image ?? Math.floor(random(1,43)),
      phase:point?.phase ?? random(0,TAU), direction:point?.direction ?? a, excited:false };
  }

  advance() {
    const p = this.path[this.path.length-1];
    this.turnLeft -= this.step;
    if (this.turnLeft <= 0) {
      this.turn = Math.random() < .78 ? -this.turn : this.turn;
      this.turnLeft = this.turnLength * random(.8,1.2);
    }
    if (this.gridStep++ % 8 === 0) {
      this.pathDensity.clear();
      for (let i=0;i<this.path.length;i+=4) {
        const q=this.path[i];
        if (q.s>=this.tail) this.pathDensity.add(q.x,q.y);
      }
    }
    // Test forward arcs over more than a half-turn. This leaves enough room
    // to turn before reaching a wall, including when approaching a corner.
    let chosen=this.steering, best=Infinity;
    for (const turn of [-1,-.62,0,.62,1]) {
      let x=p.x,y=p.y,angle=this.heading,risk=0,density=0,near=0,coverage=0;
      const sampled=new Set();
      const ds=this.radius*.18;
      for (let n=0;n<20;n++) {
        const nextAngle=angle+turn*ds/this.radius;
        const mid=(angle+nextAngle)/2;
        x+=Math.cos(mid)*ds; y+=Math.sin(mid)*ds; angle=nextAngle;
        const clearance=Math.min(x-this.margin,this.w-this.margin-x,
          y-this.margin,this.h-this.margin-y);
        risk=Math.max(risk,Math.max(0,-clearance)/this.radius);
        near+=Math.max(0,1-clearance/this.radius)*.08;
        if (n<6) density+=this.pathDensity.at(x,y)*.12;
        const cell=this.coverage.index(x,y);
        if (!sampled.has(cell)) {
          sampled.add(cell);
          coverage+=this.coverage.loss(x,y);
        }
      }
      const score=risk*1000 + near + density + 7*coverage/Math.max(1,sampled.size)
        + Math.abs(turn-this.turn*.62)*.45 + Math.abs(turn-this.steering)*.35;
      if (score<best) { best=score; chosen=turn; }
    }
    this.steering=chosen;
    const delta=chosen*this.step/this.radius;
    const mid=this.heading+delta/2;
    const x=p.x+Math.cos(mid)*this.step;
    const y=p.y+Math.sin(mid)*this.step;
    this.heading+=delta;
    this.head += this.step;
    const next={x,y,s:this.head};
    // Start a fresh coverage pass once nearly all reachable cells are crossed.
    if (this.coverage.count >= GRID*GRID*.88 || this.head-this.lastCoverageGain > Math.max(this.w,this.h)*6) {
      this.coverage.clear(); this.lastCoverageGain=this.head;
    }
    const before=this.coverage.count;
    this.coverage.markSegment(p,next);
    if (this.coverage.count>before) this.lastCoverageGain=this.head;
    this.path.push(next);
  }

  sample(s) {
    const path = this.path;
    let lo=0, hi=path.length-1;
    while (lo+1<hi) { const mid=(lo+hi)>>1; if (path[mid].s<=s) lo=mid; else hi=mid; }
    const a=path[lo], b=path[hi], t=clamp((s-a.s)/(b.s-a.s || 1),0,1);
    const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy)||1;
    return {x:a.x+dx*t,y:a.y+dy*t,nx:-dy/len,ny:dx/len};
  }

  spawnArrows() {
    while (this.nextStart + this.arrowLength <= this.head) {
      const id=this.nextId++;
      this.arrows.push({id, start:this.nextStart, dots:[], ready:false,
        launchAt:this.time + (this.time === 0 ? id*.16 : 0), excited:false});
      this.nextStart += this.spacing;
    }
  }

  arrowPoints(arrow) {
    const L=this.arrowLength, base=arrow.start, points=[];
    const put = (t,offset=0) => {
      const p=this.sample(base+t*L);
      points.push({x:p.x+p.nx*offset,y:p.y+p.ny*offset});
    };
    // Nine shaft samples, three on each wing and the tip.
    for (let i=0;i<9;i++) put(.74*i/8);
    const wing=L*.23;
    for (const sign of [-1,1]) {
      for (let i=0;i<3;i++) {
        const t=i/3;
        put(.74+.26*t,sign*wing*(1-t));
      }
    }
    put(1);
    return points;
  }

  update(dt) {
    dt=clamp(dt,0,.06); this.time+=dt;
    this.checkExcitementTimeout();
    this.carry+=this.speed*dt;
    while (this.carry>=this.step) { this.advance(); this.carry-=this.step; }
    this.tail=Math.max(0,this.head-this.trailLength);
    while (this.path.length>3 && this.path[1].s < this.tail-this.step) this.path.shift();
    while (this.arrows.length && this.arrows[0].start < this.tail) {
      const arrow=this.arrows.shift();
      // Dissolve the old arrow into freely drifting particles.
      for (const dot of arrow.dots) this.background.push(this.makeDrifter(dot));
      if (this.background.length > BACKGROUND_LIMIT) this.background.splice(0, this.background.length - BACKGROUND_LIMIT);
      if (this.target === arrow.id || (this.target !== null && this.target <= arrow.id)) {
        this.resetExcitement();
      }
    }
    this.spawnArrows();
    this.updateDrifters(dt);
    this.updateAssembly(dt);
  }

  launchArrow(arrow) {
    if (this.background.length < ARROW_DOTS) return;
    const points=this.arrowPoints(arrow);
    for (const p of points) {
      // Draw a real nearby particle, with some randomness in the selection.
      let best=-1, score=Infinity;
      for (let i=0;i<this.background.length;i++) {
        const d=this.background[i], cost=distance(d,p)*random(.8,1.5);
        if (cost<score) { score=cost; best=i; }
      }
      const dot=this.background.splice(best,1)[0];
      dot.tx=p.x; dot.ty=p.y; dot.arrived=false;
      arrow.dots.push(dot);
    }
  }

  updateAssembly(dt) {
    if (!this.pressed) return;
    for (const arrow of this.arrows) {
      if (arrow.ready || this.time < arrow.launchAt) continue;
      if (!arrow.dots.length) this.launchArrow(arrow);
      if (!arrow.dots.length) continue;
      let arrived=0;
      for (const d of arrow.dots) {
        if (d.arrived) { arrived++; continue; }
        const dx=d.tx-d.x, dy=d.ty-d.y, r=Math.hypot(dx,dy);
        if (r<2) {
          d.x=d.tx; d.y=d.ty; d.arrived=true; arrived++; continue;
        }
        // Steer with momentum and a sideways wandering component.
        const speed=Math.min(105,r*3.5);
        const sway=Math.sin(this.time*3+d.phase)*Math.min(28,r*.7);
        const vx=dx/r*speed - dy/r*sway;
        const vy=dy/r*speed + dx/r*sway;
        const blend=1-Math.exp(-dt*3.2);
        d.vx+=(vx-d.vx)*blend; d.vy+=(vy-d.vy)*blend;
        d.x+=d.vx*dt; d.y+=d.vy*dt;
      }
      arrow.ready=arrived===ARROW_DOTS;
    }
  }

  setPressed(pressed) {
    if (this.pressed===pressed) return;
    this.pressed=pressed;
    if (pressed) {
      this.arrows.forEach((arrow,i)=>{ arrow.launchAt=this.time+i*.16; });
      return;
    }
    this.pointer=null;
    for (const arrow of this.arrows) {
      for (const dot of arrow.dots) this.background.push(this.makeDrifter(dot));
      arrow.dots=[]; arrow.ready=false;
    }
    if (this.background.length>BACKGROUND_LIMIT) this.background.splice(0,this.background.length-BACKGROUND_LIMIT);
    this.resetExcitement();
  }

  updateDrifters(dt) {
    const dots=this.background, cell=28, grid=new Map();
    const density=this.dotDensity;
    density.clear();
    for (const d of dots) density.add(d.x,d.y);
    for (const a of this.arrows) for (const d of a.dots) density.add(d.x,d.y);
    const key=(x,y)=>x+','+y;
    for (const d of dots) {
      const k=key(Math.floor(d.x/cell),Math.floor(d.y/cell));
      if (!grid.has(k)) grid.set(k,[]);
      grid.get(k).push(d);
    }
    for (const d of dots) {
      if (d.locked || d.inTransit) continue;
      let fx=0, fy=0;
      const gx=Math.floor(d.x/cell), gy=Math.floor(d.y/cell);
      for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
        for (const other of grid.get(key(gx+i,gy+j)) || []) {
          if (other===d) continue;
          const dx=d.x-other.x, dy=d.y-other.y, r=Math.hypot(dx,dy);
          if (r>0 && r<22) { const f=(22-r)/22; fx+=dx/r*f; fy+=dy/r*f; }
        }
      }
      const wall=Math.min(18,Math.min(this.w,this.h)*.05);
      const left=Math.max(0,1-d.x/wall), right=Math.max(0,1-(this.w-d.x)/wall);
      const top=Math.max(0,1-d.y/wall), bottom=Math.max(0,1-(this.h-d.y)/wall);
      const wallX=(d.vx<0 ? left*left : 0)-(d.vx>0 ? right*right : 0), wallY=(d.vy<0 ? top*top : 0)-(d.vy>0 ? bottom*bottom : 0);
      // Smooth density gradients plus a strong inward force at the boundary.
      const cw=this.w/GRID, ch=this.h/GRID;
      const gradientX=density.at(d.x+cw,d.y)-density.at(d.x-cw,d.y);
      const gradientY=density.at(d.x,d.y+ch)-density.at(d.x,d.y-ch);
      // Each particle wanders independently. Turn its preferred heading inward
      // before reaching a wall so it does not keep pushing against the edge.
      d.direction += (Math.random()-.5)*Math.sqrt(dt)*1.5;
      if (wallX || wallY) {
        const desired=Math.atan2(Math.sin(d.direction)+wallY*4,
          Math.cos(d.direction)+wallX*4);
        d.direction+=angleDelta(d.direction,desired)*Math.min(1,dt*4);
      }
      const vx=Math.cos(d.direction)*30, vy=Math.sin(d.direction)*30;
      d.vx+=((vx-d.vx)*.9 + fx*25 - gradientX*18 + wallX*25)*dt;
      d.vy+=((vy-d.vy)*.9 + fy*25 - gradientY*18 + wallY*25)*dt;
      if (this.pointer) {
        const dx=d.x-this.pointer.x, dy=d.y-this.pointer.y, r=Math.hypot(dx,dy);
        const radius=140;
        if (r<radius) {
          const nx=r>0.01 ? dx/r : Math.cos(d.phase);
          const ny=r>0.01 ? dy/r : Math.sin(d.phase);
          const force=140*Math.pow(1-r/radius,2);
          d.vx+=nx*force*dt; d.vy+=ny*force*dt;
        }
      }
      const speed=Math.hypot(d.vx,d.vy);
      if (speed>75) { d.vx*=75/speed; d.vy*=75/speed; }
      d.x+=d.vx*dt; d.y+=d.vy*dt;
      // Safety reflection prevents particles from sticking at the boundary.
      if (d.x<4 || d.x>this.w-4) {
        d.x=clamp(d.x,4,this.w-4); d.vx=(d.x<=4 ? 1 : -1)*Math.abs(d.vx);
        d.direction=Math.atan2(Math.sin(d.direction),Math.cos(d.direction)*(d.x<=4 ? 1 : -1));
      }
      if (d.y<4 || d.y>this.h-4) {
        d.y=clamp(d.y,4,this.h-4); d.vy=(d.y<=4 ? 1 : -1)*Math.abs(d.vy);
        d.direction=Math.atan2(Math.sin(d.direction)*(d.y<=4 ? 1 : -1),Math.cos(d.direction));
      }
    }
  }

  movePointer(x,y) {
    if (!this.pressed) return false;
    const end={x,y}, from=this.pointer;
    this.pointer=end;
    if (!from) return false;
    const len=distance(from,end);
    if (len<.5) return false;
    const steps=Math.min(300,Math.ceil(len/4));
    for (let i=1;i<=steps;i++) {
      const p={x:from.x+(x-from.x)*i/steps,y:from.y+(y-from.y)*i/steps};
      if (this.tracePoint(p)) return true;
    }
    return false;
  }

  isComplete() {
    return this.progress>0 && this.arrows.some(a=>a.ready) && this.arrows.every(a=>!a.ready || a.excited);
  }

  resetExcitement() {
    for (const arrow of this.arrows) arrow.excited=false;
    this.progress=0; this.target=null; this.checkpoint=0; this.lastExcitedAt=null;
  }

  checkExcitementTimeout() {
    if (this.lastExcitedAt !== null && this.time-this.lastExcitedAt > EXCITEMENT_WINDOW) {
      this.resetExcitement();
    }
  }

  tracePoint(p) {
    this.checkExcitementTimeout();
    const tolerance=clamp(this.arrowLength*.36,12,30);
    if (this.target===null) {
      const first=this.arrows[0];
      if (!first || (!first.ready && !first.dots.length) || distance(p,this.sample(first.start))>tolerance) return false;
      this.target=first.id; this.checkpoint=1;
      return false;
    }
    const index=this.arrows.findIndex(a=>a.id===this.target);
    if (index<0) return false;
    const arrow=this.arrows[index];
    if ((!arrow.ready && !arrow.dots.length) || (index>0 && !this.arrows[index-1].excited)) return false;
    const marks=[0,.35,.7,1];
    const goal=this.sample(arrow.start+marks[this.checkpoint]*this.arrowLength);
    if (distance(p,goal)>tolerance) return false;
    this.checkpoint++;
    if (this.checkpoint<marks.length) return false;
    arrow.excited=true;
    this.lastExcitedAt=this.time;
    this.progress++;
    this.checkpoint=0;
    this.target=arrow.id+1;
    return this.isComplete();
  }
}










