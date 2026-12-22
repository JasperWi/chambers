const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const random=(a,b)=>a+Math.random()*(b-a);
const smooth=t=>t*t*(3-2*t);
export const SPLATTER_COUNT=43;
export const BLOOD_MAX_SPEED=9;

export class SplatterWalker {
  constructor(w,h) {
    this.w=w; this.h=h;
    this.duration=2.15; this.overlap=.28; this.urgency=0; this.settling=null;
    this.size=28;
    this.particles=[{x:w/2,y:h/2,age:0,image:1,angle:0}];
  }
  nextPosition(previous,player) {
    const margin=Math.min(40,this.w*.18,this.h*.18);
    let best=null,score=-Infinity;
    for (let i=0;i<16;i++) {
      const angle=random(0,Math.PI*2),distance=random(this.size*.45,this.size*1.15);
      const x=clamp(previous.x+Math.cos(angle)*distance,margin,Math.max(margin,this.w-margin));
      const y=clamp(previous.y+Math.sin(angle)*distance,margin,Math.max(margin,this.h-margin));
      const edge=Math.min(x,y,this.w-x,this.h-y);
      const corner=Math.hypot(Math.min(x,this.w-x),Math.min(y,this.h-y));
      const away=player ? Math.hypot(x-player.x,y-player.y) : 0;
      const move=Math.hypot(x-previous.x,y-previous.y);
      const value=away*.8 + Math.min(edge,100)*.7 + Math.min(corner,150)*.35 + move*.3;
      if (value>score) { score=value; best={x,y}; }
    }
    return best;
  }
  update(dt,player) {
    const newest=this.particles[this.particles.length-1];
    let rate=1, allowHop=true;
    if (player) {
      const distance=Math.hypot(newest.x-player.x,newest.y-player.y);
      if (distance>=600) {
        if (!this.settling) {
          const needsHop=newest.age>=this.duration-.75 || this.particles.length>1;
          const needsFadeIn=newest.age<.35;
          if (!needsHop && !needsFadeIn) { this.urgency=0; return; }
          this.settling={hop:needsHop,rate:Math.max(1,BLOOD_MAX_SPEED*this.urgency)};
        }
        rate=this.settling.rate;
        allowHop=this.settling.hop;
      } else {
        this.settling=null;
        const target=smooth(clamp(1-distance/600,0,1));
        this.urgency+=(target-this.urgency)*(1-Math.exp(-4*dt));
        rate=BLOOD_MAX_SPEED*this.urgency;
      }
    }
    const elapsed=dt*rate;
    for (const p of this.particles) p.age+=elapsed;
    if (allowHop && newest.age>=this.duration-this.overlap) {
      this.particles.push({...this.nextPosition(newest,player),age:0,
        image:1+Math.floor(Math.random()*SPLATTER_COUNT),angle:0});
      if (this.settling) this.settling.hop=false;
    }
    this.particles=this.particles.filter(p=>p.age<this.duration);
    if (this.settling && !this.settling.hop
      && this.particles[this.particles.length-1].age>=.35 && this.particles.length===1) {
      this.settling=null; this.urgency=0;
    }
  }
  opacity(p) {
    const fadeIn=.35,fadeOut=.75;
    return smooth(clamp(Math.min(p.age/fadeIn,((p.life ?? this.duration)-p.age)/fadeOut),0,1));
  }
}




