const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>t*t*(3-2*t);

// Each round uses bounded camera coordinates. A snapshot bridges round resets.
export class PaperZoom {
  constructor() {
    this.phase='play';
  }
  update(world,w,h) {
    const reset=this.phase==='pulse-out' && world.phase==='pulse-in';
    const z=world.zoom;
    const total={
      z,
      x:.5-world.camera.x*z,
      y:.5-world.camera.y*z
    };
    this.phase=world.phase;
    const level=Math.max(0,Math.floor(Math.log2(total.z)));
    const factor=2**level, scale=total.z/factor;
    const layer=n=>{
      const divisor=2**n, s=total.z/divisor;
      const tile=512*s;
      const wrap=v=>((v%tile)+tile)%tile;
      // Both texture layers share the symbols' camera translation. Only
      // their tile frequency differs during the resolution crossfade.
      const x=wrap(total.x*w+n*137*s);
      const y=wrap(total.y*h+n*211*s);
      const file=n%4===0 ? 'paper.webp' : `paper_${n%4}.webp`;
      return {file,size:tile,position:`${x}px ${y}px`};
    };
    const previousOpacity=world.phase==='pulse-in'
      ? 1-smooth(clamp(world.phaseTime/(.8/2),0,1)) : 0;
    return {current:layer(level),next:layer(level+1),
      blend:smooth(clamp((scale-1.45)/.55,0,1)),reset,previousOpacity};
  }
}
