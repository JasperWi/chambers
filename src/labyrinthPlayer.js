import { Follower, overlaps, textureEllipse } from './follower';
import { bloodScale } from './entityScale.js';

export function dotObstacle(dot,images) {
  const image=images[dot.image-1];
  return textureEllipse(dot.x,dot.y,dot.size,image?.naturalWidth||1,image?.naturalHeight||1,dot.phase);
}
export function bloodObstacle(p,image) {
  const w=image?.naturalWidth||0,h=image?.naturalHeight||0;
  if (!w || !h) return null;
  return textureEllipse(p.x,p.y,Math.max(w,h)*bloodScale(w,h),w,h);
}
export class LabyrinthPlayer extends Follower {
  constructor(w,h) {
    super(w,h);
    this.frameTime=0; this.frameDirection=this.direction;
    this.spawned=false;
  }
  place(obstacles) {
    if (this.spawned) return;
    const free=(x,y)=>!obstacles.some(o=>overlaps(this.shape(x,y),o));
    if (!free(this.x,this.y)) {
      for (let r=8;r<Math.max(this.w,this.h);r+=8) {
        let found=false;
        for (let i=0;i<16;i++) {
          const a=i*Math.PI/8,x=this.x+Math.cos(a)*r,y=this.y+Math.sin(a)*r;
          const margin=this.size*.44;
          if (x>=margin && y>=margin && x<=this.w-margin && y<=this.h-margin && free(x,y)) {
            this.x=x; this.y=y; found=true; break;
          }
        }
        if (found) break;
      }
    }
    this.target={x:this.x,y:this.y}; this.spawned=true;
  }
  animate(dt) {
    if (this.frameDirection!==this.direction) { this.frameDirection=this.direction; this.frameTime=0; }
    else this.frameTime+=dt;
  }
}

