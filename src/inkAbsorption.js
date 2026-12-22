const framesByImage = new WeakMap();
const STEPS = 24;
let blendCanvas;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const smooth = t => t*t*(3-2*t);

function hash(x,y,seed) {
  let n=Math.imul(x+seed*31,374761393)+Math.imul(y+seed*17,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x,y,scale,seed) {
  const gx=Math.floor(x/scale), gy=Math.floor(y/scale);
  const u=smooth(x/scale-gx), v=smooth(y/scale-gy);
  const a=hash(gx,gy,seed)*(1-u)+hash(gx+1,gy,seed)*u;
  const b=hash(gx,gy+1,seed)*(1-u)+hash(gx+1,gy+1,seed)*u;
  return a*(1-v)+b*v;
}

// Precompute absorption frames once per texture, at its native resolution.
function framesFor(image,seed) {
  if (framesByImage.has(image)) return framesByImage.get(image);
  const w=image.naturalWidth,h=image.naturalHeight;
  const source=document.createElement('canvas');
  source.width=w; source.height=h;
  const ctx=source.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,w,h);
  const thresholds=new Float32Array(w*h);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=y*w+x, alpha=pixels.data[i*4+3]/255;
    const grain=.58*noise(x,y,7,seed)+.28*noise(x,y,3,seed+7)+.14*hash(x,y,seed);
    thresholds[i]=.22+.56*grain+.08*(alpha-.5);
  }
  const frames=[source];
  for (let step=1;step<=STEPS;step++) {
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const out=canvas.getContext('2d'), data=out.createImageData(w,h);
    data.data.set(pixels.data);
    const progress=step/STEPS;
    for (let i=0;i<w*h;i++) {
      const t=clamp((progress-thresholds[i]+.16)/.32,0,1);
      data.data[i*4+3]=Math.round(pixels.data[i*4+3]*(1-smooth(t)));
    }
    out.putImageData(data,0,0); frames.push(canvas);
  }
  framesByImage.set(image,frames);
  return frames;
}

export function paintAbsorbingSplatter(ctx,image,x,y,strength,seed) {
  if (!image?.complete || !image.naturalWidth || strength<=0) return;
  const frames=framesFor(image,seed);
  const position=clamp(1-strength,0,1)*STEPS;
  const lo=Math.floor(position), hi=Math.min(STEPS,lo+1), mix=position-lo;
  const left=Math.round(x-image.naturalWidth/2), top=Math.round(y-image.naturalHeight/2);
  ctx.save();
  ctx.filter="saturate(55%) brightness(1.3) blur("+((1-strength)*1.8).toFixed(2)+"px)";
  if (mix===0) { ctx.drawImage(frames[lo],left,top); ctx.restore(); return; }
  // Blend on a transparent surface so the paper is composited only once.
  if (!blendCanvas) blendCanvas=document.createElement('canvas');
  const w=image.naturalWidth,h=image.naturalHeight;
  if (blendCanvas.width!==w || blendCanvas.height!==h) {
    blendCanvas.width=w; blendCanvas.height=h;
  }
  const blend=blendCanvas.getContext('2d');
  blend.clearRect(0,0,w,h);
  blend.globalCompositeOperation='source-over'; blend.globalAlpha=1-mix;
  blend.drawImage(frames[lo],0,0);
  blend.globalCompositeOperation='lighter'; blend.globalAlpha=mix;
  blend.drawImage(frames[hi],0,0);
  blend.globalAlpha=1; blend.globalCompositeOperation='source-over';
  ctx.drawImage(blendCanvas,left,top);
  ctx.restore();
}



