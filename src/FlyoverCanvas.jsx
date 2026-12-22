import React from 'react';
import { FlyoverWorld } from './flyoverWorld.js';
import { arrivalPoints, START_SYMBOL_SCALE } from './starChasing.js';
import { paintSymbol, preloadSymbols } from './symbolSprites.js';
import { symbolCatalog } from './symbolCatalog.js';

let hillImages;
function loadHills() {
  if (!hillImages) hillImages=Array.from({length:55},(_,i)=>{
    const image=new Image();
    image.onload=()=>{
      // Keep the original transparent ink and soften only its lowest slopes.
      const sprite=document.createElement('canvas');
      sprite.width=image.naturalWidth; sprite.height=image.naturalHeight;
      const ctx=sprite.getContext('2d');
      ctx.drawImage(image,0,0);
      ctx.globalCompositeOperation='destination-in';
      const fade=ctx.createLinearGradient(0,0,0,sprite.height);
      fade.addColorStop(0,'#000'); fade.addColorStop(.7,'#000');
      fade.addColorStop(1,'#0000');
      ctx.fillStyle=fade; ctx.fillRect(0,0,sprite.width,sprite.height);
      image.sprite=sprite;
    };
    image.src=import.meta.env.BASE_URL+'assets/hills_normal_'+(i+1)+'.png';
    return image;
  });
  return hillImages;
}

function cloudTexture() {
  const size=256,texture=new Float32Array(size*size);
  const smooth=t=>t*t*(3-2*t);
  function hash(x,y,n) {
    x=(x%n+n)%n; y=(y%n+n)%n;
    let a=Math.imul(x+41,374761393)+Math.imul(y+17,668265263);
    a=Math.imul(a^(a>>>13),1274126177);
    return ((a^(a>>>16))>>>0)/4294967295;
  }
  function noise(x,y,n) {
    const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
    return (hash(ix,iy,n)*(1-u)+hash(ix+1,iy,n)*u)*(1-v)+
      (hash(ix,iy+1,n)*(1-u)+hash(ix+1,iy+1,n)*u)*v;
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u=x/size,v=y/size;
    texture[y*size+x]=noise(u*4,v*4,4)*.72+noise(u*8,v*8,8)*.22+
      noise(u*16,v*16,16)*.06;
  }
  return texture;
}

function makeStars() {
  let seed=94271;
  const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  return Array.from({length:420},()=>({
    azimuth:(random()*2-1)*Math.PI,elevation:Math.asin(.01+random()*.99),
    radius:.45+random()**3*1.05,opacity:.22+random()*.48
  }));
}

function paintStars(ctx,stars,world,w,h,opening=0) {
  const white=world.starWhiteness();
  const color=Math.round(37+(255-37)*white);
  ctx.save(); ctx.fillStyle=`rgb(${color},${color},${color})`;
  if (opening>0) ctx.globalCompositeOperation='destination-out';
  for (const star of stars) {
    const p=world.projectStar(star,w,h);
    if (!p) continue;
    ctx.globalAlpha=star.opacity+(1-star.opacity)*white;
    ctx.beginPath(); ctx.arc(p.x,p.y,star.radius*(1+2*opening),0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}

function paintLanding(ctx,points,world,w,h,progress,expansion=0) {
  const normal=symbolCatalog.bowl.normal[0];
  for (const point of points) {
    const p=point.star ? world.projectStar(point.star,w,h) : {x:point.x*w,y:point.y*h};
    if (!p) continue;
    const size=point.size*Math.min(w,h)*(.2*progress+.8*expansion)*START_SYMBOL_SCALE;
    paintSymbol(ctx,point.file || normal,p.x,p.y,size,point.odd);
  }
}

function paintSky(ctx,world,w,h) {
  const night=world.nightAmount();
  if (night<=0) return;
  ctx.save(); ctx.fillStyle='#000'; ctx.globalAlpha=night;
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(w,0);
  for (let i=32;i>=0;i--) {
    const x=i/32;
    const p=world.pitchPoint(x*w,world.horizon(x)*h,w,h);
    ctx.lineTo(x*w,p ? Math.max(0,Math.min(h,p.y)) : h);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function makeCloudPlane() {
  const surface=document.createElement('canvas');
  surface.width=400; surface.height=240;
  const ctx=surface.getContext('2d'),pixels=ctx.createImageData(400,240);
  const texture=cloudTexture();
  function sample(x,z) {
    const u=((x/1.6%1)+1)%1*256,v=((z/1.6%1)+1)%1*256;
    const a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
    return (texture[b*256+a]*(1-fx)+texture[b*256+(a+1)%256]*fx)*(1-fy)+
      (texture[((b+1)%256)*256+a]*(1-fx)+texture[((b+1)%256)*256+(a+1)%256]*fx)*fy;
  }
  return {
    surface,
    render(world) {
      const data=pixels.data;
      for (let y=0;y<240;y++) for (let x=0;x<400;x++) {
        const u=(x+.5)/400,v=(y+.5)/240,i=(y*400+x)*4;
        const ray=world.skyRay(u,v);
        if (ray.z<=.008) { data[i+3]=0; continue; }
        const levelU=.5+.58*ray.x/ray.z,levelV=.48-.72*ray.y/ray.z;
        const scale=(levelV-world.horizon(Math.max(-.5,Math.min(1.5,levelU)))-.03)/world.groundRise();
        if (scale<=0) { data[i+3]=0; continue; }
        const depth=.24/scale-.24;
        const alpha=world.distanceOpacity(depth);
        if (alpha<=0) { data[i+3]=0; continue; }
        const heading=world.heading(),localX=(levelU-.5)/scale,localZ=.24/scale;
        const wx=world.camera+localX*Math.cos(heading)+localZ*Math.sin(heading);
        const wz=world.forward-localX*Math.sin(heading)+localZ*Math.cos(heading)-.24;
        const n=sample(wx,wz),shade=Math.max(0,Math.min(1,(n-.18)*1.2));
        data[i]=251-12*shade; data[i+1]=250-11*shade; data[i+2]=247-9*shade;
        data[i+3]=255*alpha*(.68+.20*shade);
      }
      ctx.putImageData(pixels,0,0);
    }
  };
}

function drawHill(ctx,image,hill,world,w,h) {
  const sourceWidth=image.width,sourceHeight=image.height;
  const aspect=sourceHeight/sourceWidth;
  const visible=Math.max(0,1-(hill.submersion||0));
  if (visible<=.001) return;
  hill={...hill,size:world.spriteSize(hill,aspect,w/h,visible)};
  const p=world.project(hill,w,h);
  const radius=hill.size*.5;
  const slices=p.width>60 ? 16 : p.width>20 ? 8 : 3;
  // Project vertical slices of a yawed plane. Their depth and height vary
  // across the sprite, producing perspective without rolling the artwork.
  for (let i=0;i<slices;i++) {
    let lo=-radius+hill.size*i/slices,hi=-radius+hill.size*(i+1)/slices;
    const za=world.cameraDepth(hill,lo),zb=world.cameraDepth(hill,hi),plane=.008;
    if (za<plane && zb<plane) continue;
    if (za<plane) lo=lo+(hi-lo)*(plane-za)/(zb-za);
    else if (zb<plane) hi=lo+(hi-lo)*(plane-za)/(zb-za);
    const a=world.projectSlice(hill,lo,w,h);
    const b=world.projectSlice(hill,hi,w,h);
    const width=b.x-a.x;
    if (width<=0 || b.x<0 || a.x>w) continue;
    const height=w*hill.size*aspect;
    const sx=sourceWidth*(lo+radius)/hill.size,sw=sourceWidth*(hi-lo)/hill.size;
    const tl=world.pitchPoint(a.x,a.y-height*a.scale*visible,w,h);
    const tr=world.pitchPoint(b.x,b.y-height*b.scale*visible,w,h);
    const bl=world.pitchPoint(a.x,a.y,w,h);
    if (!tl || !tr || !bl) continue;
    ctx.save();
    ctx.transform(tr.x-tl.x,tr.y-tl.y,bl.x-tl.x,bl.y-tl.y,tl.x,tl.y);
    ctx.drawImage(image,sx,0,sw,sourceHeight*visible,0,0,1.01,1);
    ctx.restore();
  }
}

export function FlyoverCanvas({onComplete}) {
  const ref=React.useRef(null),complete=React.useRef(onComplete);
  complete.current=onComplete;
  React.useEffect(()=>{
    preloadSymbols();
    const canvas=ref.current,ctx=canvas.getContext('2d'),world=new FlyoverWorld();
    const images=loadHills(),clouds=makeCloudPlane(),stars=makeStars();
    let w=1,h=1,frame=0,last=0,landing=null,ending=-1,holes=[];
    function resize() {
      const box=canvas.getBoundingClientRect();
      w=Math.max(1,box.width); h=Math.max(1,box.height);
      const dpr=Math.min(window.devicePixelRatio||1,1.5);
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    }
    function move(e) {
      const box=canvas.getBoundingClientRect();
      world.steer(e.clientX-box.left,w);
      world.look(e.clientY-box.top,h);
    }
    function tick(now) {
      const dt=last ? Math.min((now-last)/1000,.06) : 0; last=now;
      if (ending>=0) {
        ending+=dt;
        const t=Math.min(1,ending),radius=3+Math.hypot(w,h)*1.5*t**3;
        ctx.clearRect(0,0,w,h);
        if (t<1) {
          ctx.fillStyle='#000'; ctx.fillRect(0,0,w,h);
          ctx.save(); ctx.globalCompositeOperation='destination-out';
          for (const p of holes) {
            ctx.beginPath(); ctx.arc(p.x,p.y,radius,0,Math.PI*2); ctx.fill();
          }
          ctx.restore();
        }
        paintLanding(ctx,landing,world,w,h,1,t);
        if (t===1) { complete.current?.(landing); return; }
        frame=requestAnimationFrame(tick); return;
      }
      world.update(dt); ctx.clearRect(0,0,w,h);
      const opening=Math.max(0,Math.min(1,(world.pitch/(Math.PI/2)-.8)/.2));
      if (opening>0 && !landing) {
        const pitch=world.pitch;
        world.pitch=Math.PI/2;
        landing=arrivalPoints(stars,world,w,h);
        world.pitch=pitch;
      }
      if (world.pitch>=Math.PI/2 && landing) {
        // Freeze the zenith view for the one-second opening into the paper.
        holes=stars.map(s=>world.projectStar(s,w,h)).filter(Boolean);
        if (!holes.length) holes=landing.map(p=>({x:p.x*w,y:p.y*h}));
        for (const p of landing) {
          const pos=p.star && world.projectStar(p.star,w,h);
          if (pos) { p.x=pos.x/w; p.y=pos.y/h; }
        }
        ending=0; frame=requestAnimationFrame(tick); return;
      }
      paintSky(ctx,world,w,h);
      paintStars(ctx,stars,world,w,h,opening);
      for (const hill of [...world.hills].sort((a,b)=>b.depth-a.depth)) {
        const image=images[hill.image-1];
        if (!image?.sprite) continue;
        const fade=world.distanceOpacity(hill.depth)*world.atmosphere(hill.depth);
        if (fade<.005) continue;
        if (world.behindCamera(hill)) continue;
        ctx.globalAlpha=hill.opacity*fade;
        drawHill(ctx,image.sprite,hill,world,w,h);
        ctx.globalAlpha=1;
      }
      clouds.render(world); ctx.drawImage(clouds.surface,0,0,w,h);
      if (landing && opening>0) paintLanding(ctx,landing,world,w,h,opening,0);
      if (world.isComplete()) { complete.current?.(); return; }
      frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(resize); observer.observe(canvas); resize();
    canvas.addEventListener('pointermove',move); canvas.addEventListener('pointerdown',move);
    frame=requestAnimationFrame(tick);
    return ()=>{ cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointermove',move); canvas.removeEventListener('pointerdown',move); };
  },[]);
  return <canvas ref={ref} aria-label="Flyover with transparent hills above a moving cloud surface." role="img"/>;
}
