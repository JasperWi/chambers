import React from 'react';
import { StarChasingWorld, peekStarArrival, START_SYMBOL_SCALE, intersectsViewport } from './starChasing.js';
import { paintSymbol, preloadSymbols } from './symbolSprites.js';
import { PaperZoom } from './paperZoom.js';

export function StarChasingCanvas({onComplete}) {
  const ref=React.useRef(null), paperRef=React.useRef(null);
  const completeRef=React.useRef(onComplete); completeRef.current=onComplete;
  React.useEffect(()=>{
    preloadSymbols();
    const canvas=ref.current,ctx=canvas.getContext('2d'),world=new StarChasingWorld(peekStarArrival());
    const paper=new PaperZoom();
    const base=import.meta.env.BASE_URL+'assets/';
    const paperCanvas=paperRef.current, paperCtx=paperCanvas.getContext('2d');
    const snapshot=document.createElement('canvas'), snapshotCtx=snapshot.getContext('2d');
    const paperImages=new Map(['paper.webp','paper_1.webp','paper_2.webp','paper_3.webp'].map(file=>{
      const image=new Image(); image.src=base+file; return [file,image];
    }));
    const patterns=new Map();
    function paintPaper(layer,alpha) {
      const image=paperImages.get(layer.file);
      if (!image?.complete || !image.naturalWidth || alpha<=0) return;
      if (!patterns.has(layer.file)) {
        const pattern=paperCtx.createPattern(image,'repeat');
        if (!pattern) return;
        patterns.set(layer.file,pattern);
      }
      const [x,y]=layer.position.split(' ').map(parseFloat), scale=layer.size/512;
      paperCtx.save(); paperCtx.globalAlpha=alpha;
      paperCtx.translate(x,y); paperCtx.scale(scale,scale);
      paperCtx.fillStyle=patterns.get(layer.file);
      paperCtx.fillRect(-x/scale,-y/scale,w/scale,h/scale);
      paperCtx.restore();
    }
    let w=1,h=1,last=0,frame=0;
    function resize() {
      const box=canvas.getBoundingClientRect();
      w=Math.max(1,box.width); h=Math.max(1,box.height);
      world.viewport={w,h};
      const dpr=Math.min(window.devicePixelRatio||1,1.5);
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      paperCanvas.width=canvas.width; paperCanvas.height=canvas.height;
      paperCtx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      snapshot.width=0; snapshot.height=0;
    }
    function move(e) {
      const box=canvas.getBoundingClientRect();
      world.steer(e.clientX-box.left,e.clientY-box.top,w,h);
    }
    function tick(now) {
      const dt=last ? Math.min((now-last)/1000,.06) : 0; last=now;
      world.update(dt); ctx.clearRect(0,0,w,h);
      if (world.finished) { completeRef.current?.(); return; }
      const layers=paper.update(world,w,h);
      if (layers.reset) {
        snapshot.width=paperCanvas.width; snapshot.height=paperCanvas.height;
        snapshotCtx.drawImage(paperCanvas,0,0);
      }
      paperCtx.fillStyle='#fcfcfa'; paperCtx.fillRect(0,0,w,h);
      paintPaper(layers.current,1); paintPaper(layers.next,layers.blend);
      if (layers.previousOpacity>0 && snapshot.width && snapshot.height) {
        paperCtx.save(); paperCtx.globalAlpha=layers.previousOpacity;
        paperCtx.drawImage(snapshot,0,0,w,h); paperCtx.restore();
      }
      const pulse=world.pulseScale();
      for (let i=0;i<world.points.length;i++) {
        const point=world.points[i],p=world.screenPoint(point);
        const oddScale=world.family==='spark' && i===world.oddIndex ? .5 : 1;
        const size=point.size*Math.min(w,h)*world.zoom*pulse*START_SYMBOL_SCALE*oddScale;
        if (!intersectsViewport(p.x,p.y,size/(2*w),size/(2*h))) continue;
        paintSymbol(ctx,world.imageFor(i),p.x*w,p.y*h,size,world.flipped(i),world.symbolOpacity());
      }
      frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(resize); observer.observe(canvas); resize();
    canvas.addEventListener('pointermove',move); canvas.addEventListener('pointerdown',move);
    frame=requestAnimationFrame(tick);
    return ()=>{ cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointermove',move); canvas.removeEventListener('pointerdown',move); };
  },[]);
  return <>
    <canvas ref={paperRef} className="star-paper" aria-hidden="true"/>
    <canvas ref={ref} className="star-symbols" aria-label="Zoom toward the symbol that differs from the others." role="img"/>
  </>;
}
