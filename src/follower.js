export const DIRECTIONS=['N','NE','E','SE','S','SW','W','NW'];
export function directionFor(dx,dy) {
  if (Math.hypot(dx,dy)<.01) return 'S';
  const angle=Math.atan2(dx,-dy);
  return DIRECTIONS[(Math.round(angle/(Math.PI/4))+8)%8];
}
export function spriteGroups(files) {
  const groups=Object.fromEntries(DIRECTIONS.map(d=>[d,[]])), fallback=[];
  for (const file of files) {
    const m=/^dir_character_(NE|SE|SW|NW|N|E|S|W)_([A-Z]+)(?:_(\d+))?\.png$/i.exec(file);
    if (m) groups[m[1].toUpperCase()].push({file,frame:m[2].toUpperCase(),number:Number(m[3]||0)});
    else fallback.push(file);
  }
  for (const list of Object.values(groups))
    list.sort((a,b)=>a.frame.localeCompare(b.frame)||a.number-b.number);
  return {groups,fallback};
}

// Oriented ellipses fitted inside the square used to draw each texture.
export function textureEllipse(x,y,size,width=size,height=size,angle=0) {
  const scale=size/Math.max(width,height,1);
  return {x,y,rx:Math.max(.5,width*scale*.44),ry:Math.max(.5,height*scale*.44),angle};
}
function support(e,ux,uy) {
  const c=Math.cos(e.angle||0),s=Math.sin(e.angle||0);
  return Math.hypot(e.rx*(ux*c+uy*s),e.ry*(-ux*s+uy*c));
}
export function overlaps(a,b) {
  const dx=b.x-a.x,dy=b.y-a.y;
  if (Math.hypot(dx,dy)>Math.max(a.rx,a.ry)+Math.max(b.rx,b.ry)) return false;
  const separated=(x,y)=>Math.abs(dx*x+dy*y)>=support(a,x,y)+support(b,x,y);
  const len=Math.hypot(dx,dy);
  if (len>0 && separated(dx/len,dy/len)) return false;
  for (let i=0;i<16;i++) {
    const t=i*Math.PI/16;
    if (separated(Math.cos(t),Math.sin(t))) return false;
  }
  return true;
}

export class Follower {
  constructor(w,h) {
    this.w=w; this.h=h; this.size=Math.min(40,Math.min(w,h)*.12);
    this.x=w*.2; this.y=h*.72; this.target={x:this.x,y:this.y};
    this.direction='S'; this.side=1; this.elapsed=0; this.aspect=1;
  }
  shape(x=this.x,y=this.y) {
    return textureEllipse(x,y,this.size,this.aspect,1);
  }
  aim(x,y) {
    this.target={x,y};
    const dx=x-this.x,dy=y-this.y;
    if (Math.hypot(dx,dy)>1) this.direction=directionFor(dx,dy);
  }
  update(dt,obstacles) {
    this.elapsed+=dt;
    const dx=this.target.x-this.x,dy=this.target.y-this.y,dist=Math.hypot(dx,dy);
    if (dist<1) return;
    this.direction=directionFor(dx,dy);
    const heading=Math.atan2(dy,dx), step=Math.min(dist,195*dt);
    const clear=(x,y)=> {
      const e=this.shape(x,y), r=Math.max(e.rx,e.ry);
      return x>=r && y>=r && x<=this.w-r && y<=this.h-r && !obstacles.some(o=>overlaps(e,o));
    };
    const angles=[0,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2];
    let best=null,score=Infinity;
    for (const offset of angles) {
      const a=heading+offset, cx=this.x+Math.cos(a)*step,cy=this.y+Math.sin(a)*step;
      // Check the swept movement in small increments.
      let valid=true;
      for (let n=1;n<=Math.ceil(step/3);n++) {
        const f=n/Math.ceil(step/3);
        if (!clear(this.x+(cx-this.x)*f,this.y+(cy-this.y)*f)) { valid=false; break; }
      }
      if (!valid) continue;
      const look=Math.min(20,dist), ahead=clear(cx+Math.cos(a)*look,cy+Math.sin(a)*look);
      const cost=Math.hypot(this.target.x-cx,this.target.y-cy)
        + Math.abs(offset)*1.5 + (offset*this.side<0 ? 1 : 0) + (ahead ? 0 : 6);
      if (cost<score) { score=cost; best={x:cx,y:cy,offset}; }
    }
    if (best) {
      this.x=best.x; this.y=best.y;
      if (best.offset) this.side=Math.sign(best.offset);
    }
  }
}

