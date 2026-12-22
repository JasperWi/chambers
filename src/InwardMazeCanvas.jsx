import React from 'react';
import { InwardMazeWorld, mazeVisibility } from './inwardMaze.js';
import { takeMazeDeparture, departingPosition } from './mazeTransition.js';
import { paintDot } from './TraceCanvas';
import { BurnTrail } from './burnTrail.js';
import { paintCursorFire, flameScaleForDistance, advanceFlameScale, resetFlameScale } from './cursorFire.js';
import { mazeBarriers, clipStampToWalls, featherTrailWalls, wallDistance } from './mazeBarriers.js';
import { inkAppearance } from './inkAppearance.js';

let lineImages;
let burnImages;
function loadBurnMarks() {
  if (!burnImages) burnImages=Array.from({length:81},(_,i)=>{
    const image=new Image();
    image.src=import.meta.env.BASE_URL+'assets/burn_mark_'+(i+1)+'.png';
    return image;
  });
  return burnImages;
}
function loadLines() {
  if (!lineImages) lineImages=Array.from({length:20},(_,i)=>{
    const image=new Image();
    image.src=import.meta.env.BASE_URL+'assets/horizontal_line_'+(i+1)+'.png';
    return image;
  });
  return lineImages;
}
const smooth=t=>t*t*(3-2*t);

function paintConnector(ctx,image,a,b,progress,opacity) {
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  if (!image?.naturalWidth || !length || progress<=0 || opacity<=0) return;
  ctx.save(); ctx.globalAlpha=opacity;
  ctx.translate(a.x,a.y); ctx.rotate(Math.atan2(dy,dx));
  ctx.drawImage(image,0,0,image.naturalWidth*progress,image.naturalHeight,
    -1,-image.naturalHeight/2,(length+2)*progress,image.naturalHeight);
  ctx.restore();
}

function paintFlight(ctx,image,flight) {
  const dx=Math.cos(flight.angle)*flight.length/2,dy=Math.sin(flight.angle)*flight.length/2;
  paintConnector(ctx,image,{x:flight.x-dx,y:flight.y-dy},{x:flight.x+dx,y:flight.y+dy},1,.5);
}

function paintExitMark(ctx,tile,burns,exit,time,index) {
  const ink=tile.getContext('2d');
  ink.clearRect(0,0,tile.width,tile.height);
  ink.globalCompositeOperation='darken';
  for (let layer=0;layer<5;layer++) {
    const age=time*.32+layer/5+index*.37,cycle=Math.floor(age),phase=age-cycle;
    const seed=(cycle*7919+layer*104729+index*31)>>>0;
    const image=burns[(Math.imul(seed+17,2654435761)>>>0)%burns.length];
    if (!image?.naturalWidth) continue;
    ink.save();
    ink.globalAlpha=Math.sin(Math.PI*phase)**2;
    ink.translate(24+Math.sin(layer*2.4)*3,24+Math.cos(layer*2.4)*3);
    ink.rotate(seed*.013);
    ink.drawImage(image,-12,-12,24,24);
    ink.restore();
  }
  ctx.drawImage(tile,exit.x-20,exit.y-20,40,40);
}

export function InwardMazeCanvas({onExit}) {
  const exitRef=React.useRef(onExit); exitRef.current=onExit;
  const ref=React.useRef(null),departureRef=React.useRef(undefined);
  React.useEffect(()=>{
    const canvas=ref.current,ctx=canvas.getContext('2d'),images=loadLines(),burns=loadBurnMarks();
    if (departureRef.current===undefined) departureRef.current=takeMazeDeparture();
    const departing=departureRef.current;
    let world=null,trail=null,buffer=null,bufferCtx=null,scratch=null,scratchCtx=null,sourceTile=null;
    let trailLayer=null,trailLayerCtx=null;
    const exitTile=document.createElement('canvas'); exitTile.width=48; exitTile.height=48;
    let scrollRemainder=0,bufferHasInk=false,inkLeft=Infinity,frame=0,last=0,painted=0,elapsed=0,settle=0,ending=null;
    const fireState={scale:1.15,recovery:0};
    function resize() {
      const box=canvas.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
      if (!w || !h || (world?.w===w && world?.h===h)) return;
      const dpr=Math.min(window.devicePixelRatio||1,1.5);
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      world=new InwardMazeWorld(w,h,{seeded:false}); last=0;
      world.warmingUp=true; settle=0;
      trail=new BurnTrail(w,h); buffer=document.createElement('canvas');
      ending=null;
      buffer.width=w; buffer.height=h; bufferCtx=buffer.getContext('2d');
      scratch=document.createElement('canvas'); scratch.width=w; scratch.height=h; scratchCtx=scratch.getContext('2d');
      trailLayer=document.createElement('canvas'); trailLayer.width=w; trailLayer.height=h; trailLayerCtx=trailLayer.getContext('2d');
      bufferCtx.globalCompositeOperation='darken'; scratchCtx.globalCompositeOperation='darken';
      scrollRemainder=0; bufferHasInk=false; inkLeft=Infinity;
      sourceTile=null;
    }
    function bakeSource() {
      if (sourceTile) return sourceTile;
      if (!trail.sourceMarks.every(mark=>burns[mark.image-1]?.naturalWidth)) return null;
      const tile=document.createElement('canvas'); tile.width=80; tile.height=80;
      const ink=tile.getContext('2d'); ink.globalCompositeOperation='darken';
      for (const mark of trail.sourceMarks) {
        const image=burns[mark.image-1];
        ink.save(); ink.translate(40+mark.dx,40+mark.dy); ink.rotate(mark.angle);
        const w=image.naturalWidth*mark.scale,h=image.naturalHeight*mark.scale;
        ink.drawImage(image,-w/2,-h/2,w,h); ink.restore();
      }
      sourceTile=tile; return tile;
    }
    function move(e) {
      if (!world || !trail) return;
      const box=canvas.getBoundingClientRect();
      const events=e.getCoalescedEvents?.() || [];
      for (const p of events.length ? events : [e]) trail.move(p.clientX-box.left,p.clientY-box.top,world);
    }
    function leave() { trail?.fail(); }
    canvas.addEventListener('pointermove',move); canvas.addEventListener('pointerdown',move);
    canvas.addEventListener('pointerleave',leave); canvas.addEventListener('pointercancel',leave);
    function tick(now) {
      if (world && (!painted || now-painted>=32)) {
        const dt=last ? Math.min((now-last)/1000,.06) : 0;
        elapsed+=dt; last=now; painted=now;
        ctx.clearRect(0,0,world.w,world.h);
        if (ending) {
          ending.time+=dt;
          const t=Math.min(1,ending.time/.85),fade=1-smooth(t);
          ctx.save(); ctx.globalAlpha=fade;
          for (const line of ending.lines) {
            const image=images[line.image-1];
            if (!image?.naturalWidth) continue;
            ctx.save(); ctx.globalAlpha=fade*line.opacity; ctx.translate(line.x+world.w*t*t*1.1,line.y);
            ctx.rotate(line.angle+t*line.spin);
            ctx.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2); ctx.restore();
          }
          for (const link of ending.links) {
            const dx=link.b.x-link.a.x,dy=link.b.y-link.a.y,shift=world.w*t*t*1.1;
            paintConnector(ctx,images[link.image-1],{x:link.a.x+shift,y:link.a.y},
              {x:link.a.x+dx+shift,y:link.a.y+dy},1,fade*link.opacity);
          }
          ctx.restore();
          if (t===1) { exitRef.current?.(ending.port); return; }
          frame=requestAnimationFrame(tick); return;
        }
        const exitDuration=departing?.length ? .8 : 0;
        if (elapsed<exitDuration) {
          for (const dot of departing) {
            const p=departingPosition(dot,elapsed/exitDuration,world.w,world.h);
            paintDot(ctx,dot,p.x,p.y,dot.size,elapsed);
          }
        } else {
          const previousTime=world.time;
          if (!world.hasFilled) {
            let advance=dt*80*1.45;
            while (advance>0 && !world.hasFilled) {
              const step=Math.min(advance,.4); world.update(step); advance-=step;
            }
          } else if (world.warmingUp) {
            settle+=dt;
            const t=Math.min(1,settle/.45);
            world.update(dt*(1.45+6.55*(1-t)**2));
            if (t===1) world.startLive();
          } else world.update(dt*1.45);
          const previousTrailState=trail.state;
          trail.update(dt,world);
          if (previousTrailState!=='idle' && trail.state==='idle') resetFlameScale(fireState);
          // Detached strokes pass behind the burn ink.
          ctx.save(); ctx.beginPath();
          ctx.rect(world.leftMargin,0,world.rightEdge-world.leftMargin,world.h); ctx.clip();
          for (const link of world.links)
            if (link.detached) paintFlight(ctx,images[link.image-1],link.flight);
          for (const bend of world.bends)
            if (bend.detached) paintFlight(ctx,images[bend.image-1],bend.flight);
          for (const line of world.lines) {
            if (!line.detached) continue;
            const image=images[line.image-1];
            if (!image?.naturalWidth) continue;
            ctx.save(); ctx.globalAlpha=.5; ctx.translate(line.x,line.y); ctx.rotate(line.spinAngle);
            ctx.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2); ctx.restore();
          }
          ctx.restore();
          const port=trail.exitAt(world);
          if (port) {
            const lines=world.lines.map(l=>({x:l.x,y:l.y,image:l.image,angle:l.spinAngle||0,
              opacity:l.detached ? .5 : smooth(Math.max(0,Math.min(1,l.age/.85)))*mazeVisibility(l,world),
              spin:(Math.random()-.5)*2})).filter(l=>l.opacity>0 && l.x>-32 && l.x<world.w+32);
            const links=[];
            function captureFlight(f,image) {
              const dx=Math.cos(f.angle)*f.length/2,dy=Math.sin(f.angle)*f.length/2;
              links.push({a:{x:f.x-dx,y:f.y-dy},b:{x:f.x+dx,y:f.y+dy},image,opacity:.5});
            }
            for (const l of world.links) {
              if (l.detached) captureFlight(l.flight,l.image);
              else links.push({a:world.anchorPosition(l.from),b:world.anchorPosition(l.to),image:l.image,
                opacity:smooth(Math.min(1,l.age/1.4))*mazeVisibility(world.anchorPosition(l.from),world)});
            }
            for (const b of world.bends) {
              if (b.detached) captureFlight(b.flight,b.image);
              else {
                const a=world.tip(b.anchor,-1),z=world.tip(b.stroke,1),p=smooth(Math.min(1,b.age/.65));
                links.push({a,b:{x:a.x+(z.x-a.x)*p,y:a.y+(z.y-a.y)*p},image:b.image,opacity:mazeVisibility(a,world)});
              }
            }
            ending={port,time:0,lines,links};
            frame=requestAnimationFrame(tick); return;
          }
          const walls=mazeBarriers(world);
          const firePoint=trail.state==='drawing' ? trail.paintPoint : trail.state==='idle' ? trail.source : null;
          if (firePoint) {
            const distance=wallDistance(trail.state==='drawing' ? trail.last : firePoint,walls);
            // Hold the brush size at the clearance boundary even if the pointer continues.
            if (trail.state!=='drawing' || distance>5)
              advanceFlameScale(fireState,Math.max(.55,flameScaleForDistance(distance)),Infinity,dt);
          }
          const stampRecovery=trail.state==='drawing' ? Math.min(1,fireState.scale/1.15) : 1;
          // Shift by whole pixels to keep the cached ink sharp and bounded to the viewport.
          scrollRemainder+=world.motionDistance(world.motion,previousTime,world.time);
          const shift=Math.floor(scrollRemainder); scrollRemainder-=shift;
          if (shift && bufferHasInk) {
            inkLeft+=shift;
            if (inkLeft>=world.w) {
              bufferCtx.clearRect(0,0,world.w,world.h); bufferHasInk=false; inkLeft=Infinity;
            }
          }
          if (shift && bufferHasInk) {
            scratchCtx.clearRect(0,0,world.w,world.h);
            if (shift<world.w) scratchCtx.drawImage(buffer,shift,0);
            [buffer,scratch]=[scratch,buffer]; [bufferCtx,scratchCtx]=[scratchCtx,bufferCtx];
          }
          if (trail.state==='idle' && bufferHasInk) {
            bufferCtx.clearRect(0,0,world.w,world.h); bufferHasInk=false; inkLeft=Infinity;
          }
          // Bake only new stamps, using the darkest ink channels on overlap.
          let paintedMarks=0;
          while (paintedMarks<trail.marks.length) {
            const mark=trail.marks[paintedMarks],image=mark.source ? bakeSource() : burns[mark.image-1];
            if (!image || (!mark.source && (!image.complete || !image.naturalWidth))) break;
            // Stamps are stored in the cache's coordinate space. Its fractional
            // offset is applied when drawing, matching the maze's exact motion.
            const appearance=inkAppearance(image,mark,mark.scale*stampRecovery*.8,wallDistance(mark,walls),mark.source);
            const w=appearance.width,h=appearance.height;
            if (appearance.scale<=.025) { paintedMarks++; continue; }
            bufferCtx.save();
            // Legacy hard clipping, kept for comparison:
            // clipStampToWalls(bufferCtx,mark,Math.hypot(w,h)/2,walls,scrollRemainder,Math.max(world.w,world.h));
            bufferCtx.translate(mark.x-scrollRemainder,mark.y); bufferCtx.rotate(mark.angle);
            bufferCtx.drawImage(appearance.image,-w/2,-h/2,w,h); bufferCtx.restore(); paintedMarks++; bufferHasInk=true;
            inkLeft=Math.min(inkLeft,mark.x-scrollRemainder-Math.hypot(w,h)/2);
          }
          if (paintedMarks) trail.discardPainted(paintedMarks);
          const source=bakeSource();
          for (const [index,exit] of Object.values(world.exits).entries()) {
            paintExitMark(ctx,exitTile,burns,exit,elapsed,index);
            paintCursorFire(ctx,exit,elapsed,1.05);
          }
          const showSource=trail.state==='idle' && source;
          if (bufferHasInk || showSource) {
            trailLayerCtx.clearRect(0,0,world.w,world.h);
            if (showSource) {
              const a=inkAppearance(source,trail.source,.8,wallDistance(trail.source,walls),true);
              if (a.scale>.025) trailLayerCtx.drawImage(a.image,trail.source.x-a.width/2,trail.source.y-a.height/2,a.width,a.height);
            }
            if (bufferHasInk) trailLayerCtx.drawImage(buffer,scrollRemainder,0);
            // Legacy edge feathering, kept for comparison:
            // featherTrailWalls(trailLayerCtx,walls);
            ctx.save(); ctx.globalAlpha=trail.state==='fading' ? trail.fade : 1;
            ctx.drawImage(trailLayer,0,0); ctx.restore();
          }
          // Maze ink is painted last so it remains in front of the trail.
          ctx.save(); ctx.beginPath();
          ctx.rect(0,0,world.rightEdge,world.h); ctx.clip();
          for (const bend of world.bends) {
            if (bend.detached) continue;
            const progress=smooth(Math.min(1,bend.age/.65));
            paintConnector(ctx,images[bend.image-1],world.tip(bend.anchor,-1),world.tip(bend.stroke,1),progress,
              mazeVisibility(world.tip(bend.anchor,-1),world));
          }
          for (const link of world.links) {
            if (link.detached) continue;
            paintConnector(ctx,images[link.image-1],world.anchorPosition(link.from),world.anchorPosition(link.to),
              1,smooth(Math.min(1,link.age/1.4))*mazeVisibility(world.anchorPosition(link.from),world));
          }
          for (const line of world.lines) {
            if (line.detached) continue;
            const image=images[line.image-1];
            if (!image?.naturalWidth) continue;
            const opacity=smooth(Math.max(0,Math.min(1,line.age/.85)));
            if (!opacity) continue;
            ctx.globalAlpha=opacity*mazeVisibility(line,world)*(line.x+image.naturalWidth/2>=world.rightEdge ? .5 : 1);
            ctx.drawImage(image,line.x-image.naturalWidth/2,line.y-image.naturalHeight/2);
          }
          ctx.restore();
          if (firePoint && (trail.state==='drawing' || source))
            paintCursorFire(ctx,firePoint,elapsed,fireState.scale,fireState.burstGlow||0);
        }
      }
      frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(resize); observer.observe(canvas); resize();
    frame=requestAnimationFrame(tick);
    return ()=>{ cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointermove',move); canvas.removeEventListener('pointerdown',move);
      canvas.removeEventListener('pointerleave',leave); canvas.removeEventListener('pointercancel',leave); };
  },[]);
  return <canvas ref={ref} role="img" aria-label="Horizontal maze strokes moving right."/>;
}
