const SIZE=40,FRAMES=48;
let frames;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>x*x*(3-2*x);

export function flameScaleForDistance(distance) {
  const approach=smooth(clamp((distance-1)/65));
  const contact=smooth(clamp((distance-1)/8));
  return 1.15*(.32+.68*approach)*contact;
}

export function resetFlameScale(state) {
  state.scale=1.15; state.recovery=0; state.burstWait=0; state.burstGlow=0;
}

export function advanceFlameScale(state,target,safeScale,dt) {
  state.burstGlow=Math.max(0,(state.burstGlow||0)-dt*7);
  if (Math.min(target,safeScale)<.35) state.recovery=1.2;
  if (target<state.scale) {
    state.scale+=(target-state.scale)*(1-Math.exp(-6*dt));
    state.burstWait=0;
  } else {
    let growthTime=dt;
    if (state.recovery>0 && target>.35) {
      const wait=Math.min(state.recovery,growthTime);
      state.recovery-=wait; growthTime-=wait;
    }
    state.burstWait=(state.burstWait||0)-growthTime;
    while (state.burstWait<=0 && state.scale<target && growthTime>0) {
      state.scale=Math.min(target,Math.max(.06,state.scale)*1.2);
      state.burstGlow=1;
      state.burstWait+=.06+Math.random()*.07;
    }
    if (state.scale>=target) state.burstWait=0;
  }
  state.scale=Math.min(state.scale,safeScale);
  return state.scale;
}

function hash(x,y) {
  let n=Math.imul(x,374761393)+Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x,y) {
  const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
  const a=hash(ix,iy)*(1-fx)+hash(ix+1,iy)*fx;
  const b=hash(ix,iy+1)*(1-fx)+hash(ix+1,iy+1)*fx;
  return a*(1-fy)+b*fy;
}
function turbulence(x,y) {
  return noise(x,y)*.48+noise(x*2.03+17,y*2.03-9)*.27+
    noise(x*4.11-23,y*4.11+31)*.16+noise(x*8.21+41,y*8.21)*.09;
}
function makeFrames() {
  const result=[];
  const bursts=Array.from({length:5},(_,i)=>({
    angle:hash(i+20,91)*Math.PI*2,phase:hash(i+72,31),strength:.14+hash(i+3,45)*.15
  }));
  for (let frame=0;frame<FRAMES;frame++) {
    const canvas=document.createElement('canvas'); canvas.width=SIZE; canvas.height=SIZE;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(SIZE,SIZE),data=pixels.data;
    const phase=frame/FRAMES*Math.PI*2;
    const tx=Math.cos(phase)*1.12+Math.cos(phase*4)*.24;
    const ty=Math.sin(phase)*1.12+Math.sin(phase*5)*.24;
    const active=bursts.map(b=>{
      const age=(frame/FRAMES-b.phase+1)%1;
      const pulse=age<.28 ? Math.sin(age/.28*Math.PI)**2 : 0;
      return {x:Math.cos(b.angle),y:Math.sin(b.angle),reach:b.strength*pulse};
    });
    for (let y=0;y<SIZE;y++) for (let x=0;x<SIZE;x++) {
      const nx=(x+.5-SIZE/2)/(SIZE/2),ny=(y+.5-SIZE/2)/(SIZE/2),radius=Math.hypot(nx,ny);
      const cloud=turbulence(nx*3.1+tx+12,ny*3.1+ty-7);
      const grain=hash(x+frame*53,y-frame*19);
      const directionX=nx/(radius||1),directionY=ny/(radius||1);
      let extension=0;
      for (const b of active) extension+=b.reach*Math.max(0,directionX*b.x+directionY*b.y)**16;
      const boundary=.65+extension+(cloud-.5)*.38;
      const edge=smooth(clamp((boundary-radius)/.36));
      if (!edge) continue;
      const ember=turbulence(nx*5.2-tx*1.6-38,ny*5.2-ty*1.6+22);
      const heat=clamp((boundary-radius)*2.1+(ember-.5)*.55);
      const hot=smooth(heat),white=clamp((heat-.72)/.28),i=(y*SIZE+x)*4;
      data[i]=225+30*hot;
      data[i+1]=48+132*hot+65*white;
      data[i+2]=8+38*hot+105*white;
      data[i+3]=255*edge*clamp(.75+grain*.25);
    }
    ctx.putImageData(pixels,0,0); result.push(canvas);
  }
  return result;
}

export function paintCursorFire(ctx,point,time,scale=1,burst=0) {
  if (!point || scale<=0) return;
  if (!frames) frames=makeFrames();
  const frame=frames[Math.floor(time*36)%FRAMES];
  const size=(17+Math.sin(time*23)*1.05+Math.sin(time*41)*.55)*scale;
  ctx.save(); ctx.imageSmoothingEnabled=true;
  ctx.globalAlpha=.92+Math.sin(time*31)*.05+Math.sin(time*53)*.03;
  ctx.drawImage(frame,point.x-size/2,point.y-size/2,size,size);
  if (burst>0) {
    ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=burst*.38;
    const flare=frames[Math.floor(time*36+burst*5)%FRAMES];
    ctx.drawImage(flare,point.x-size/2,point.y-size/2,size,size);
  }
  ctx.restore();
}
