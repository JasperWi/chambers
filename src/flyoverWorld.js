const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const random=(a,b)=>a+Math.random()*(b-a);
const SPAWN_DEPTH=6;

export class FlyoverWorld {
  constructor() {
    this.time=0; this.camera=0; this.forward=0; this.lateral=0; this.aim=0; this.bank=0;
    this.pitch=0; this.pitchRate=0; this.pitchVelocity=0;
    this.hills=[]; this.nextSpawn=0;
    for (let row=0;row<12;row++) {
      const depth=.04+(row+random(.1,.9))/12*(SPAWN_DEPTH-.04);
      this.addRow(depth,10);
    }
  }
  addRow(depth,count=4) {
    for (let i=0;i<count;i++) this.addHill(depth,(i+random(.08,.92))/count*1.4-.2);
  }
  addHill(depth=1.5,screenX=null) {
    const scale=.24/(.24+depth);
    // Sample in projected screen space so distant hills cover the full view.
    let x=screenX;
    if (x===null) {
      let best=-Infinity;
      for (let i=0;i<8;i++) {
        const candidate=random(-.15,1.15);
        const score=Math.min(...this.hills.map(h=>{
          const otherScale=.24/(.24+h.depth);
          const otherX=.5+(h.x-this.camera)*otherScale;
          return Math.abs(candidate-otherX)+Math.abs(depth-h.depth)*.24;
        }));
        if (score>best) { best=score; x=candidate; }
      }
    }
    this.hills.push({x:this.camera+(x-.5)/scale,yaw:random(-.3,.3),
      depth, image:1+Math.floor(Math.random()*55), size:random(.20,.40),submersion:random(.45,1.10),
      opacity:random(.65,.95)});
  }
  steer(x,width) { this.aim=clamp(x/width*2-1,-1,1); }
  look(y,height) {
    const position=clamp(y/height,0,1);
    // Hold near the top to climb. The downward zone starts higher and responds faster.
    const up=clamp((.16-position)/.16,0,1);
    const down=clamp((position-.38)/.62,0,1);
    this.pitchRate=.12*up*up-1.25*down;
  }
  update(dt) {
    dt=clamp(dt,0,.06); this.time+=dt;
    this.bank+=(this.aim-this.bank)*(1-Math.exp(-dt*3));
    this.pitchVelocity+=(this.pitchRate-this.pitchVelocity)*(1-Math.exp(-dt*5));
    this.pitch=clamp(this.pitch+this.pitchVelocity*dt,0,Math.PI/2);
    this.camera+=this.bank*dt*.22;
    this.lateral+=this.bank*dt*.22;
    // Recenter coordinates during long flights without moving the scenery.
    if (Math.abs(this.camera)>12) {
      const shift=this.camera;
      for (const hill of this.hills) hill.x-=shift;
      this.camera=0;
    }
    this.forward+=dt*.075;
    for (const hill of this.hills) hill.depth-=dt*.075;
    this.hills=this.hills.filter(hill=>!this.behindCamera(hill));
    this.nextSpawn-=dt;
    while (this.nextSpawn<=0) {
      this.addRow(SPAWN_DEPTH,8);
      if (Math.abs(this.bank)>.2) {
        const side=this.bank<0 ? random(-.2,.12) : random(.88,1.2);
        this.addHill(SPAWN_DEPTH,side);
      }
      this.nextSpawn+=random(.18,.36);
    }
  }
  horizon(x) { return .48+.035*(x-.5)**2*4; }
  groundRise() { return .12; }
  spriteSize(hill,imageAspect,viewportAspect,visible) {
    // Keep even the highest visible peak below the camera's eye level.
    const heightLimit=this.groundRise()*.55;
    return Math.min(hill.size*.55,heightLimit/Math.max(.0001,imageAspect*viewportAspect*visible));
  }
  distanceOpacity(depth) {
    const t=clamp((depth-1.8)/4.2,0,1);
    return 1-t*t*(3-2*t);
  }
  atmosphere(depth) {
    const t=clamp((depth-.25)/3.1,0,1);
    return 1-.65*t*t*(3-2*t);
  }
  cameraDepth(hill,localX) {
    const yaw=hill.yaw||0,heading=this.heading();
    const dx=hill.x-this.camera+localX*Math.cos(yaw);
    const dz=hill.depth+.24+localX*Math.sin(yaw);
    return dx*Math.sin(heading)+dz*Math.cos(heading);
  }
  behindCamera(hill) {
    return Math.max(this.cameraDepth(hill,-hill.size/2),this.cameraDepth(hill,hill.size/2))<.008;
  }
  heading() { return this.bank*.18; }
  nightAmount() {
    const t=clamp(this.pitch/(Math.PI/2),0,1);
    return t*t*(3-2*t);
  }
  starWhiteness() {
    const t=clamp(this.pitch/(Math.PI/2*.42),0,1);
    return t*t*(3-2*t);
  }
  pitchPoint(x,y,width,height) {
    const rx=(x/width-.5)/.58,ry=(.48-y/height)/.72;
    const c=Math.cos(this.pitch),s=Math.sin(this.pitch);
    const cy=ry*c-s,cz=ry*s+c;
    if (cz<=.008) return null;
    return {x:(.5+.58*rx/cz)*width,y:(.48-.72*cy/cz)*height};
  }
  skyRay(u,v) {
    const x=(u-.5)/.58,y=(.48-v)/.72,c=Math.cos(this.pitch),s=Math.sin(this.pitch);
    return {x,y:y*c+s,z:-y*s+c};
  }
  projectStar(star,width,height) {
    // A distant sky shell has a small parallax compared with the terrain.
    const angle=star.azimuth-this.heading()-this.lateral/120;
    const bearing=Math.atan2(Math.sin(angle),Math.cos(angle));
    const ce=Math.cos(star.elevation),x3=ce*Math.sin(bearing);
    const y3=Math.sin(star.elevation),z3=ce*Math.cos(bearing);
    const cy=y3*Math.cos(this.pitch)-z3*Math.sin(this.pitch);
    const cz=y3*Math.sin(this.pitch)+z3*Math.cos(this.pitch);
    if (cz<=.008) return null;
    const x=.5+x3/cz*.58;
    const y=.48-cy/cz*.72;
    if (x<0 || x>1 || y<0 || y>1) return null;
    return {x:x*width,y:y*height};
  }
  projectSlice(hill,localX,width,height) {
    const yaw=hill.yaw||0,heading=this.heading();
    const dx=hill.x-this.camera+localX*Math.cos(yaw);
    const dz=hill.depth+.24+localX*Math.sin(yaw);
    const cameraX=dx*Math.cos(heading)-dz*Math.sin(heading);
    const cameraZ=dx*Math.sin(heading)+dz*Math.cos(heading);
    const scale=.24/Math.max(.008,cameraZ);
    const x=.5+cameraX*scale;
    const y=this.horizon(clamp(x,-.5,1.5))+.03+this.groundRise()*scale;
    return {x:x*width,y:y*height,scale,cameraZ};
  }
  project(hill,width,height) {
    const center=this.projectSlice(hill,0,width,height);
    const left=this.projectSlice(hill,-hill.size/2,width,height);
    const right=this.projectSlice(hill,hill.size/2,width,height);
    return {...center,width:Math.max(0,right.x-left.x)};
  }
  isComplete() { return false; }
}
