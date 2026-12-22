const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function flockSpeed(distance) {
  const t=clamp(1-distance/600,0,1);
  return 1+3*t*t*(3-2*t);
}
const spacing=5.5;
const smooth=t=>t*t*(3-2*t);
const GRID=20;

// A low-cost attraction field toward occupied wall cells.
export class WallField {
  constructor() {
    this.x=new Float32Array(GRID*GRID);
    this.y=new Float32Array(GRID*GRID);
    this.tx=new Float32Array(GRID*GRID);
    this.ty=new Float32Array(GRID*GRID);
    this.present=false;
    this.timer=0;
  }
  rebuild(dt,lines,w,h) {
    this.timer-=dt;
    if (this.timer>0) return;
    this.timer=.12;
    const cells=new Map();
    for (const line of lines) for (const m of line.members) {
      const i=clamp(Math.floor(m.dot.x/w*GRID),0,GRID-1);
      const j=clamp(Math.floor(m.dot.y/h*GRID),0,GRID-1),k=j*GRID+i;
      const c=cells.get(k) || {x:0,y:0,n:0};
      c.x+=m.dot.x; c.y+=m.dot.y; c.n++; cells.set(k,c);
    }
    const walls=[...cells.values()].map(c=>({x:c.x/c.n,y:c.y/c.n,n:c.n}));
    this.x.fill(0); this.y.fill(0);
    this.present=walls.length>0;
    if (!this.present) return;
    for (let j=0;j<GRID;j++) for (let i=0;i<GRID;i++) {
      const x=(i+.5)*w/GRID,y=(j+.5)*h/GRID;
      let best=Infinity,wall=null;
      for (const c of walls) {
        const score=Math.hypot(c.x-x,c.y-y)/(1+Math.min(c.n,8)*.04);
        if (score<best) { best=score; wall=c; }
      }
      const dx=wall.x-x,dy=wall.y-y,r=Math.hypot(dx,dy)||1;
      this.x[j*GRID+i]=dx/r; this.y[j*GRID+i]=dy/r;
      this.tx[j*GRID+i]=wall.x; this.ty[j*GRID+i]=wall.y;
    }
  }
  force(dot,w,h,blood) {
    if (!this.present) return {x:0,y:0};
    const i=clamp(Math.floor(dot.x/w*GRID),0,GRID-1);
    const j=clamp(Math.floor(dot.y/h*GRID),0,GRID-1),k=j*GRID+i;
    let x=this.tx[k],y=this.ty[k];
    if (blood) {
      // Prefer a position just beyond the wall, on its blood-facing side.
      const bx=blood.x-x,by=blood.y-y,r=Math.hypot(bx,by)||1;
      const phase=dot.phase ?? 0;
      const forward=26+Math.sin(phase*3)*8;
      const sideways=Math.cos(phase*2)*18;
      x+=bx/r*forward-by/r*sideways;
      y+=by/r*forward+bx/r*sideways;
    }
    const dx=x-dot.x,dy=y-dot.y,r=Math.hypot(dx,dy);
    if (r<1) return {x:0,y:0};
    const strength=Math.min(1,r/12);
    return {x:dx/r*strength,y:dy/r*strength};
  }
}

export class DefenseFlock {
  constructor() {
    this.lines=[];
    this.membership=new Map();
    this.incoming=new Map();
    this.refresh=0;
    this.seedCredit=1;
    this.field=new WallField();
  }
  radius(w) { return w*.4; }
  point(line,k) {
    return {x:line.x+Math.cos(line.angle)*k*spacing,
      y:line.y+Math.sin(line.angle)*k*spacing};
  }
  inSector(p,player,blood) {
    const ax=blood.x-player.x,ay=blood.y-player.y;
    const bx=p.x-player.x,by=p.y-player.y;
    const a=Math.hypot(ax,ay),b=Math.hypot(bx,by);
    return a>0 && b>0 && (ax*bx+ay*by)/(a*b)>=Math.SQRT1_2;
  }
  formationWeight(dot,player,blood,radius) {
    const ax=blood.x-player.x,ay=blood.y-player.y,length=Math.hypot(ax,ay);
    if (!length) return 0;
    const dx=dot.x-player.x,dy=dot.y-player.y,r=Math.hypot(dx,dy);
    const along=(dx*ax+dy*ay)/(length*length);
    const across=Math.abs(dx*ay-dy*ax)/length;
    if (r<18 || r>radius || along<=0 || along>=1 || dist(dot,blood)<=85 ||
        !this.inSector(dot,player,blood)) return 0;
    const corridor=Math.max(12,Math.min(radius*.55,length*.40));
    const center=Math.exp(-2*((along-.55)/.38)**2);
    const lateral=Math.exp(-2*(across/corridor)**2);
    return center*lateral;
  }
  endpoint(line,side) {
    const members=[...line.members].sort((a,b)=>a.k-b.k);
    return side<0 ? members[0] : members[members.length-1];
  }
  hasIncoming(line) {
    return [...this.incoming.values()].some(r=>r.line===line);
  }
  mergeNearby() {
    for (let i=0;i<this.lines.length;i++) for (let j=i+1;j<this.lines.length;j++) {
      const a=this.lines[i],b=this.lines[j];
      if (this.hasIncoming(a) || this.hasIncoming(b)) continue;
      for (const sa of [-1,1]) for (const sb of [-1,1]) {
        if (dist(this.endpoint(a,sa).dot,this.endpoint(b,sb).dot)>spacing*1.5) continue;
        const left=[...a.members].sort((u,v)=>u.k-v.k);
        const right=[...b.members].sort((u,v)=>u.k-v.k);
        if (sa<0) left.reverse();
        if (sb>0) right.reverse();
        a.members=[...left,...right].map((m,k)=>({dot:m.dot,k}));
        for (const m of a.members) this.membership.set(m.dot,a);
        this.lines.splice(j,1);
        return;
      }
    }
  }
  growthTarget(line,side,player) {
    const members=[...line.members].sort((a,b)=>a.k-b.k);
    const pending=[...this.incoming.values()].filter(r=>r.line===line);
    const end=side<0 ? members[0] : members[members.length-1];
    let origin=end.dot, k=end.k;
    for (const r of pending) if (side*r.k>side*k) {
      k=r.k; origin=r.target;
    }
    const radial=Math.atan2(origin.y-player.y,origin.x-player.x);
    let ux=-Math.sin(radial),uy=Math.cos(radial);
    let ox=Math.cos(line.angle)*side,oy=Math.sin(line.angle)*side;
    if (members.length>1) {
      const neighbor=side<0 ? members[1].dot : members[members.length-2].dot;
      ox=origin.x-neighbor.x; oy=origin.y-neighbor.y;
    }
    if (ux*ox+uy*oy<0) { ux=-ux; uy=-uy; }
    // Aim into nearby gaps before extending the natural tangent.
    let gap=null,best=45;
    for (const other of this.lines) {
      if (other===line) continue;
      for (const s of [-1,1]) {
        const p=this.endpoint(other,s).dot,dx=p.x-origin.x,dy=p.y-origin.y,r=Math.hypot(dx,dy);
        if (r<best && r>0 && (dx*ux+dy*uy)/r>.35) { best=r; gap=p; }
      }
    }
    if (gap) {
      if (best<=spacing*1.5) return null;
      ux=(gap.x-origin.x)/best; uy=(gap.y-origin.y)/best;
    }
    return {k:k+side,target:{x:origin.x+ux*spacing,y:origin.y+uy*spacing}};
  }
  dissolve(line) {
    for (const m of line.members) {
      m.dot.locked=false;
      m.dot.vx=Math.cos(m.dot.direction)*8;
      m.dot.vy=Math.sin(m.dot.direction)*8;
      this.membership.delete(m.dot);
    }
    for (const [dot,r] of this.incoming) if (r.line===line) {
      dot.inTransit=false; this.incoming.delete(dot);
    }
  }
  checkQuarters(line,realDt,player,blood) {
    line.checkElapsed=(line.checkElapsed ?? 0)+realDt;
    const playerDistance=dist(player,blood);
    while (line.checkElapsed>=8 && line.members.length) {
      line.checkElapsed-=8;
      const quarter=line.quarter ?? 0;
      line.quarter=(quarter+1)%4;
      const ordered=[...line.members].sort((a,b)=>a.k-b.k);
      const section=ordered.filter((m,i)=>Math.floor(i*4/ordered.length)===quarter);
      if (!section.length || Math.min(...section.map(m=>dist(m.dot,blood)))<=playerDistance) continue;
      const removed=new Set(section);
      for (const m of section) {
        m.dot.locked=false;
        m.dot.vx=Math.cos(m.dot.direction ?? 0)*8;
        m.dot.vy=Math.sin(m.dot.direction ?? 0)*8;
        this.membership.delete(m.dot);
      }
      line.members=line.members.filter(m=>!removed.has(m));
    }
    return line.members.length>0;
  }
  update(dt,dots,player,blood,w,h,realDt=dt) {
    if (!player || !blood) return;
    const bloodDistance=dist(player,blood);
    const urgency=(flockSpeed(bloodDistance)-1)/3;
    const close=smooth(clamp((240-bloodDistance)/160,0,1));
    this.seedCredit=Math.min(6,this.seedCredit+dt*(2+28*urgency+30*urgency*urgency)*(1+2*close));
    this.lines=this.lines.filter(line=>{
      if (!this.checkQuarters(line,realDt,player,blood)) {
        this.dissolve(line); return false;
      }
      return true;
    });

    // Incoming dots travel independently and lock only after reaching their slot.
    for (const [dot,r] of this.incoming) {
      const target=r.target ?? this.point(r.line,r.k);
      if (dist(target,blood)<78) {
        dot.inTransit=false; this.incoming.delete(dot); continue;
      }
      const dx=target.x-dot.x,dy=target.y-dot.y,d=Math.hypot(dx,dy);
      const step=Math.min(d,180*dt,d*12*dt);
      const nx=d ? dot.x+dx/d*step : dot.x;
      const ny=d ? dot.y+dy/d*step : dot.y;
      if (Math.hypot(nx-blood.x,ny-blood.y)<72) {
        dot.inTransit=false; this.incoming.delete(dot); continue;
      }
      dot.x=nx; dot.y=ny;
      if (d<.65) {
        dot.x=target.x; dot.y=target.y; dot.vx=0; dot.vy=0;
        dot.inTransit=false; dot.locked=true;
        r.line.members.push({dot,k:r.k});
        this.membership.set(dot,r.line); this.incoming.delete(dot);
      }
    }

    this.refresh-=dt;
    if (this.refresh<=0) {
      this.refresh=.025;
      this.mergeNearby();
      for (const d of dots) {
        if (d.locked || d.inTransit) continue;
        let nearest=null,best=Infinity;
        for (const line of this.lines) for (const m of line.members) {
          const r=dist(d,m.dot);
          if (r<best) { best=r; nearest=line; }
        }
        if (!nearest || best>48+24*urgency || nearest.members.length>=48) continue;
        const low=this.growthTarget(nearest,-1,player);
        const high=this.growthTarget(nearest,1,player);
        const plans=[low,high].filter(Boolean).sort((a,b)=>dist(d,a.target)-dist(d,b.target));
        const plan=plans[0];
        if (!plan) continue;
        const target=plan.target, k=plan.k;
        if (target.x<4 || target.y<4 || target.x>w-4 || target.y>h-4
          || dist(target,blood)<78 || !this.inSector(target,player,blood)) continue;
        if (nearest.members.length+[...this.incoming.values()].filter(r=>r.line===nearest).length>=48) continue;
        d.inTransit=true; this.incoming.set(d,{line:nearest,k,target});
      }
      const radius=this.radius(w);
      // More seed attempts per second as the player approaches blood.
      while (this.seedCredit>=1 && this.lines.length<24+Math.floor(8*close)) {
        const candidates=[];
        for (const d of dots) {
          if (d.locked || d.inTransit || this.lines.some(line=>line.members.some(m=>dist(m.dot,d)<48))) continue;
          const weight=this.formationWeight(d,player,blood,radius);
          if (weight>0) candidates.push({dot:d,weight});
        }
        if (!candidates.length) break;
        this.seedCredit--;
        let pick=Math.random()*candidates.reduce((sum,c)=>sum+c.weight,0),index=0;
        while (index<candidates.length-1 && pick>candidates[index].weight) {
          pick-=candidates[index].weight; index++;
        }
        const d=candidates[index].dot;
        const angle=Math.atan2(d.y-player.y,d.x-player.x)+Math.PI/2;
        const line={x:d.x,y:d.y,angle,members:[{dot:d,k:0}]};
        d.locked=true; d.vx=0; d.vy=0;
        this.lines.push(line); this.membership.set(d,line);
      }
    }
    const bloodPull=240*urgency;
    this.field.rebuild(dt,this.lines,w,h);
    for (const d of dots) {
      if (d.locked || d.inTransit) continue;
      const pull=this.field.force(d,w,h,blood);
      d.vx+=pull.x*85*dt; d.vy+=pull.y*85*dt;
      const dx=d.x-blood.x,dy=d.y-blood.y,r=Math.hypot(dx,dy)||.001;
      // Build attraction with player proximity, leaving the blood exclusion
      // zone intact and easing the pull in outside it.
      const blend=smooth(clamp((r-120)/100,0,1));
      const pullStrength=bloodPull*blend*clamp(r/360,0,1);
      d.vx-=dx/r*pullStrength*dt; d.vy-=dy/r*pullStrength*dt;
      if (r<160) {
        const push=35*smooth(1-r/160);
        d.vx+=dx/r*push*dt; d.vy+=dy/r*push*dt;
      }
    }
  }
}

