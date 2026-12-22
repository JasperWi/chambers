import React from 'react';
import { TraceWorld } from './traceWorld';
import { SplatterWalker, SPLATTER_COUNT } from './splatterWalker';
import { paintAbsorbingSplatter } from './inkAbsorption';
import { overlaps } from './follower';
import { LabyrinthPlayer, dotObstacle, bloodObstacle } from './labyrinthPlayer';
import { preloadCharacters, characterFrame } from './characterSprites';
import { DefenseFlock, flockSpeed } from './defenseFlock';
import { ENTITY_SCALE, bloodScale } from './entityScale';
import { saveMazeDeparture } from './mazeTransition.js';
import { startOpacity } from './startFade.js';

const images=Array.from({length:42},(_,i)=>{
  const image=new Image();
  image.src=import.meta.env.BASE_URL+'assets/dot_'+(i+1)+'.png';
  return image;
});

let departingWorld=null;
let splatterImages;
function loadSplatters() {
  if (!splatterImages) splatterImages=Array.from({length:SPLATTER_COUNT},(_,i)=>{
    const image=new Image();
    image.src=import.meta.env.BASE_URL+'assets/blood_splatter_'+(i+1)+'.png';
    return image;
  });
  return splatterImages;
}
function releaseArrows(world) {
  world.pointer=null;
  for (const arrow of world.arrows)
    for (const dot of arrow.dots) world.background.push(world.makeDrifter(dot));
  world.arrows=[];
  world.resetExcitement();
}
function paintSplatters(ctx,walker) {
  const images=loadSplatters();
  for (const p of walker.particles) {
    const image=images[p.image-1];
    if (!image?.naturalWidth) continue;
    const scale=bloodScale(image.naturalWidth,image.naturalHeight);
    ctx.save(); ctx.translate(p.x,p.y); ctx.scale(scale,scale);
    paintAbsorbingSplatter(ctx,images[p.image-1],0,0,walker.opacity(p),p.image);
    ctx.restore();
  }
}

export function paintDot(ctx, dot, x, y, size, time, excited = false) {
  const image = images[dot.image-1];
  if (!image?.complete || !image.naturalWidth) return;
  const phase = dot.phase ?? 0;
  if (excited) {
    x += Math.sin(time*13 + phase*3)*1.15;
    y += Math.cos(time*16 + phase*2)*1.15;
  }
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(phase);
  const ratio = image.naturalWidth / image.naturalHeight;
  const w = ratio >= 1 ? size : size*ratio;
  const h = ratio >= 1 ? size/ratio : size;
  ctx.drawImage(image,-w/2,-h/2,w,h);
  ctx.restore();
}

function paintCharacter(ctx,player) {
  const image=characterFrame(player.direction,player.frameTime);
  if (!image?.complete || !image.naturalWidth) {
    ctx.save(); ctx.translate(player.x,player.y);
    ctx.fillStyle='#365f53'; ctx.beginPath();
    ctx.ellipse(0,0,player.size*.32,player.size*.4,0,0,Math.PI*2); ctx.fill(); ctx.restore();
    return;
  }
  const w=image.naturalWidth*ENTITY_SCALE,h=image.naturalHeight*ENTITY_SCALE;
  ctx.drawImage(image,Math.round(player.x-w/2),Math.round(player.y-h/2),w,h);
}

export function TraceCanvas({ onComplete, mode='trace' }) {
  const canvasRef = React.useRef(null), worldRef = React.useRef(null), playerRef = React.useRef(null);
  const completeRef = React.useRef(onComplete);
  completeRef.current = onComplete;
  React.useEffect(() => {
    const canvas=canvasRef.current, ctx=canvas.getContext('2d');
    let frame=0, last=0, lastPaint=0, done=false, width=0, height=0, walker=null, player=null, defense=null, flockBoost=1;
    function finish(world) {
      departingWorld=world;
      done=true; completeRef.current?.();
    }
    function resize() {
      const box=canvas.getBoundingClientRect();
      if (box.width<1 || box.height<1) return;
      const w=Math.round(box.width), h=Math.round(box.height);
      if (w===width && h===height) return;
      width=w; height=h;
      const dpr=Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
      const world=mode==='labyrinth' && departingWorld && departingWorld.w===w && departingWorld.h===h
        ? departingWorld : new TraceWorld(w,h);
      departingWorld=null;
      if (mode==='labyrinth') {
        releaseArrows(world); walker=new SplatterWalker(w,h); loadSplatters();
        player=new LabyrinthPlayer(w,h); playerRef.current=player; preloadCharacters(); defense=new DefenseFlock();
        player.place(world.background.map(d=>dotObstacle(d,images)));
      }
      worldRef.current=world;
      last=0; lastPaint=0;
    }
    function tick(now) {
      if (done) return;
      if (!lastPaint || now-lastPaint>=32) {
        const world=worldRef.current;
        if (world) {
          const dt=last ? Math.min((now-last)/1000,.06) : 0;
          if (mode==='labyrinth') {
            const blood=walker.particles[walker.particles.length-1];
            const distance=Math.hypot(player.x-blood.x,player.y-blood.y);
            const targetBoost=flockSpeed(distance);
            flockBoost+=(targetBoost-flockBoost)*(1-Math.exp(-4*dt));
            const simTime=dt*flockBoost;
            world.time+=simTime;
            // Keep drifting dots from entering the character's hitbox.
            const previous=world.background.map(d=>({x:d.x,y:d.y}));
            defense.update(simTime,world.background,player,blood,width,height,dt);
            const steps=Math.max(1,Math.ceil(simTime/.05));
            for (let i=0;i<steps;i++) world.updateDrifters(simTime/steps);
            const sprite=characterFrame(player.direction,player.frameTime);
            if (sprite?.complete && sprite.naturalWidth) {
              player.size=Math.max(sprite.naturalWidth,sprite.naturalHeight)*ENTITY_SCALE;
              player.aspect=sprite.naturalWidth/sprite.naturalHeight;
            }
            const playerShape=player.shape();
            for (let i=0;i<world.background.length;i++) {
              const d=world.background[i];
              if (overlaps(playerShape,dotObstacle(d,images))) {
                d.x=previous[i].x; d.y=previous[i].y;
                const dx=d.x-player.x,dy=d.y-player.y,len=Math.hypot(dx,dy)||1;
                d.vx=dx/len*18; d.vy=dy/len*18;
                d.direction=Math.atan2(d.vy,d.vx);
              }
            }
            player.update(dt,world.background.map(d=>dotObstacle(d,images)));
            player.animate(dt);
            walker.update(dt,player);
            const bloodImages=loadSplatters();
            for (const p of walker.particles) {
              const shape=bloodObstacle(p,bloodImages[p.image-1]);
              if (shape && walker.opacity(p)>.2 && overlaps(player.shape(),shape)) {
                saveMazeDeparture(world.background);
                done=true; completeRef.current?.(); return;
              }
            }
          } else {
            world.update(dt);
            if (world.isComplete()) { finish(world); return; }
          }
          ctx.clearRect(0,0,width,height);
          ctx.globalAlpha=mode==='trace' ? startOpacity() : 1;
          for (const d of world.background) paintDot(ctx,d,d.x,d.y,d.size,world.time);
          if (walker) paintSplatters(ctx,walker);
          if (player) paintCharacter(ctx,player);
          const hint=world.arrows.find(a=>a.ready) ?? world.arrows.find(a=>a.dots.length);
          for (const arrow of world.arrows) {
            for (const d of arrow.dots) {
              paintDot(ctx,d,d.x,d.y,d.size,world.time,arrow.excited || arrow === hint);
            }
          }
          ctx.globalAlpha=1;
          last=now; lastPaint=now;
        }
      }
      frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(resize);
    observer.observe(canvas); resize();
    frame=requestAnimationFrame(tick);
    return () => { done=true; cancelAnimationFrame(frame); observer.disconnect(); worldRef.current=null; playerRef.current=null; };
  }, [mode]);
  function move(e) {
    const world=worldRef.current;
    if (!world) return;
    if (mode==='labyrinth') {
      const rect=canvasRef.current.getBoundingClientRect();
      // The character faces the cursor even while an obstacle blocks it.
      playerRef.current?.aim(e.clientX-rect.left,e.clientY-rect.top);
      return;
    }
    if (!world.pressed) return;
    const rect=canvasRef.current.getBoundingClientRect();
    const events=e.nativeEvent.getCoalescedEvents?.() || [];
    const points=events.length ? events : [e.nativeEvent];
    for (const p of points) {
      if (world.movePointer(p.clientX-rect.left,p.clientY-rect.top)) {
        departingWorld=world; completeRef.current?.(); return;
      }
    }
  }
  function down(e) {
    if (mode!=='labyrinth') {
      worldRef.current?.setPressed(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    move(e);
  }
  function leave() {
    const world=worldRef.current;
    if (!world) return;
    world.pointer=null;
    if (mode!=='labyrinth') world.setPressed(false);
  }
  return <canvas ref={canvasRef} onPointerMove={move} onPointerDown={down} onPointerLeave={leave} onPointerCancel={leave} onPointerUp={leave}
    aria-label={mode==='labyrinth' ? 'Drifting dots and fading splatter.' : 'Moving dot arrows. Trace the arrows in order from their tails to their tips.'} role="img"/>;
}












