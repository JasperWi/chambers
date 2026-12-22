import { mazeVisibility } from './inwardMaze.js';

export function pointSegmentDistance(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}

export function wallDistance(point,segments) {
  let distance=Infinity;
  for (const [a,b] of segments) distance=Math.min(distance,pointSegmentDistance(point,a,b)-2);
  return Math.max(0,distance);
}

export function keepClearOfWalls(point,segments,reference=point,clearance=5) {
  let p={...point};
  const radius=clearance+2;
  for (let pass=0;pass<3;pass++) {
    let changed=false;
    for (const [a,b] of segments) {
      const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
      const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(len2||1)));
      const x=a.x+t*dx,y=a.y+t*dy,ox=p.x-x,oy=p.y-y,d=Math.hypot(ox,oy);
      if (d>=radius) continue;
      let nx=ox,ny=oy;
      if (d<1e-6) {
        nx=-dy; ny=dx;
        if ((reference.x-x)*nx+(reference.y-y)*ny<0) { nx=-nx; ny=-ny; }
      }
      const n=Math.hypot(nx,ny)||1;
      p={x:x+nx/n*radius,y:y+ny/n*radius}; changed=true;
    }
    if (!changed) break;
  }
  return p;
}

export function safeInkScale(radius,distance) {
  return Math.max(0,Math.min(1.2,(distance-1)/(radius||1)));
}

export function mazeBarriers(world,includeDetached=false) {
  const segments=[];
  if (world.centerWall) segments.push(world.centerWall);
  for (const l of world.lines) {
    if (l.age<=0 || (l.detached && !includeDetached)) continue;
    if (mazeVisibility(l,world)<.15) continue;
    const angle=l.detached ? l.spinAngle : 0,c=Math.cos(angle)*16,s=Math.sin(angle)*16;
    segments.push(seededSegment({x:l.x-c,y:l.y-s},{x:l.x+c,y:l.y+s},l));
  }
  for (const l of world.links) if (!l.detached && l.age>0 && mazeVisibility(world.anchorPosition(l.from),world)>=.15)
    segments.push(seededSegment(world.anchorPosition(l.from),world.anchorPosition(l.to),l));
  for (const b of world.bends) if (!b.detached && b.age>0 && mazeVisibility(world.tip(b.anchor,-1),world)>=.15) {
    const a=world.tip(b.anchor,-1),z=world.tip(b.stroke,1),t=Math.min(1,b.age/.65);
    segments.push(seededSegment(a,{x:a.x+(z.x-a.x)*t,y:a.y+(z.y-a.y)*t},b));
  }
  return segments;
}

// Keep a stamp on the side of each nearby wall containing its center.
export function clipStampToWalls(ctx,point,radius,segments,offset,extent) {
  for (const [a,b] of segments) {
    if (pointSegmentDistance(point,a,b)>radius+5) continue;
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if (!len) continue;
    const tx=dx/len,ty=dy/len;
    const side=(point.x-a.x)*(-ty)+(point.y-a.y)*tx;
    const sign=side>=0 ? 1 : -1,nx=-ty*sign,ny=tx*sign;
    const x=a.x-offset,y=a.y,reach=extent*3+100;
    ctx.beginPath(); ctx.moveTo(x-tx*reach,y-ty*reach);
    ctx.lineTo(x+tx*reach,y+ty*reach);
    ctx.lineTo(x+tx*reach+nx*reach,y+ty*reach+ny*reach);
    ctx.lineTo(x-tx*reach+nx*reach,y-ty*reach+ny*reach); ctx.closePath(); ctx.clip();
  }
}

export function featherTrailWalls(ctx,segments) {
  ctx.save(); ctx.globalCompositeOperation='source-atop';
  ctx.lineCap='round'; ctx.lineJoin='round'; ctx.strokeStyle='#ffcf91';
  ctx.beginPath();
  for (const [a,b] of segments) { ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); }
  // Warm the ink near the wall without reducing its opacity.
  for (const [width,alpha] of [[14,.12],[12,.2],[10,.3],[8,.45],[6,.65],[4,.8]]) {
    ctx.lineWidth=width; ctx.globalAlpha=alpha; ctx.stroke();
  }
  // Cut an irregular, smoothly varying 0–5 px gap beyond the wall edge.
  ctx.globalCompositeOperation='destination-out'; ctx.globalAlpha=1;
  ctx.beginPath();
  for (const segment of segments) {
    const [a,b]=segment,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if (!len) continue;
    const nx=-dy/len,ny=dx/len,steps=Math.max(1,Math.ceil(len/2)),points=[];
    for (let i=0;i<=steps;i++) {
      const t=i/steps,r=2+wallGap(segment.seed||1,t*len);
      points.push({x:a.x+dx*t,y:a.y+dy*t,r});
    }
    ctx.moveTo(points[0].x+nx*points[0].r,points[0].y+ny*points[0].r);
    for (const p of points) ctx.lineTo(p.x+nx*p.r,p.y+ny*p.r);
    for (let i=points.length-1;i>=0;i--) {
      const p=points[i]; ctx.lineTo(p.x-nx*p.r,p.y-ny*p.r);
    }
    ctx.closePath();
    for (const p of [points[0],points.at(-1)]) {
      ctx.moveTo(p.x+p.r,p.y); ctx.arc(p.x,p.y,p.r,0,Math.PI*2,true);
    }
  }
  ctx.fill();
  ctx.lineWidth=1.5; ctx.globalAlpha=.35; ctx.stroke();
  ctx.restore();
}
const seeds=new WeakMap();
let nextSeed=1;
function seededSegment(a,b,owner) {
  if (!seeds.has(owner)) seeds.set(owner,nextSeed++);
  const segment=[a,b]; segment.seed=seeds.get(owner); return segment;
}
function hash(n) {
  let x=Math.imul(n^0x45d9f3b,0x45d9f3b);
  x=Math.imul(x^(x>>>16),0x45d9f3b);
  return ((x^(x>>>16))>>>0)/4294967295;
}
export function wallGap(seed,distance) {
  const t=distance/4,cell=Math.floor(t),f=t-cell,s=f*f*(3-2*f);
  const a=hash(seed*7919+cell*104729),b=hash(seed*7919+(cell+1)*104729);
  return 5*(a+(b-a)*s);
}


