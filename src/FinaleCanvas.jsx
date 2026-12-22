import React from 'react';
import { codeSlots, revealSlot } from './codeSlots.js';
import { intersectsViewport } from './starChasing.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const INK='#4f5796';
const WORD_SCALE=.54/5;
const WORD_COUNT=105;
const MARK_SIZE=.014;
const MARK_SCALE=MARK_SIZE/.026;
const asset=import.meta.env.BASE_URL+'assets/';
const words=['word_name_0.webp','word_name_1.webp','word_name_2.webp'];

export function FinaleCanvas({mode,found,onComplete,onReveal,onReturn}) {
  const ref=React.useRef(null), callbacks=React.useRef(null);
  callbacks.current={onComplete,onReveal,onReturn,found};
  React.useEffect(()=>{
    const canvas=ref.current, ctx=canvas.getContext('2d');
    let w=1,h=1,frame=0,last=0,elapsed=0,phase='play',phaseTime=0;
    let camera={x:.5,y:.5}, aim={x:.5,y:.5}, zoom=1, auto=null, slots=null;
    const images=[...words,'word_cute_0.webp','word_cute_1.webp','word_cute_2.webp'].map(file=>{
      const img=new Image(); img.src=asset+file; return img;
    });
    let wordPositions=[];
    let odd=0, marks=[];
    function setup() {
      elapsed=0; phaseTime=0; phase='play'; zoom=1; camera={x:.5,y:.5}; auto=null;
      wordPositions=[];
      if (mode==='word-chase') {
        for (let tries=0;wordPositions.length<WORD_COUNT && tries<100000;tries++) {
          const p={x:.22+Math.random()*.56,y:.22+Math.random()*.56};
          if (wordPositions.every(q=>Math.abs(p.x-q.x)>.041 || Math.abs(p.y-q.y)>.023)) wordPositions.push(p);
        }
      }
      odd=Math.floor(Math.random()*wordPositions.length);
      if (mode==='minus-chase') {
        marks=[];
        const cells=new Map(), gap=MARK_SIZE*.65;
        const key=(x,y)=>`${x},${y}`;
        for (let tries=0;marks.length<1536 && tries<100000;tries++) {
          const p={x:.20+Math.random()*.60,y:.20+Math.random()*.60};
          const cx=Math.floor(p.x/gap),cy=Math.floor(p.y/gap);
          let clear=true;
          for (let y=cy-1;y<=cy+1;y++) for (let x=cx-1;x<=cx+1;x++)
            for (const q of cells.get(key(x,y)) || [])
              if (Math.abs(p.x-q.x)<gap && Math.abs(p.y-q.y)<gap) clear=false;
          if (!clear) continue;
          const id=key(cx,cy), bucket=cells.get(id) || [];
          bucket.push(p); cells.set(id,bucket); marks.push(p);
        }
        const central=marks.map((p,i)=>({p,i})).filter(({p})=>p.x>.36 && p.x<.64 && p.y>.36 && p.y<.64);
        odd=central[Math.floor(Math.random()*central.length)].i;
      }
    }
    setup();
    function resize() {
      const box=canvas.getBoundingClientRect();
      w=Math.max(1,box.width); h=Math.max(1,box.height);
      const dpr=Math.min(window.devicePixelRatio||1,1.5);
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    }
    function screen(p) { return {x:(.5+(p.x-camera.x)*zoom)*w,y:(.5+(p.y-camera.y)*zoom)*h}; }
    function wordSize() { return Math.min(w*.12,h*.19)*WORD_SCALE*zoom; }
    function move(e) {
      const r=canvas.getBoundingClientRect();
      aim={x:clamp((e.clientX-r.left)/w,0,1),y:clamp((e.clientY-r.top)/h,0,1)};
    }
    function click(e) {
      move(e);
      if (mode!=='word-chase' || phase!=='play') return;
      const x=aim.x*w,y=aim.y*h, size=wordSize();
      const hit=wordPositions.findIndex(p=>{
        const s=screen(p);
        return intersectsViewport(s.x/w,s.y/h,size*1.5/w,size/(2*h)) &&
          Math.abs(x-s.x)<size*1.5 && Math.abs(y-s.y)<size*.5;
      });
      if (hit===odd) { phase='success'; phaseTime=0; }
      else if (hit>=0) { phase='retry'; phaseTime=0; }
    }
    function steer(next) {
      const step=1/zoom-1/next;
      camera.x+=(aim.x-.5)*step; camera.y+=(aim.y-.5)*step;
      const edge=.5/next;
      camera.x=clamp(camera.x,edge,1-edge); camera.y=clamp(camera.y,edge,1-edge);
      zoom=next;
    }
    function drawWords(alpha) {
      const size=wordSize();
      wordPositions.forEach((p,i)=>{
        const s=screen(p),img=images[i===odd ? 3+i%3 : i%3];
        if (!intersectsViewport(s.x/w,s.y/h,size*1.5/w,size/(2*h))) return;
        ctx.globalAlpha=alpha;
        if (img.naturalWidth) ctx.drawImage(img,s.x-size*1.5,s.y-size/2,size*3,size);
      });
      ctx.globalAlpha=1;
    }
    function drawMarks(otherOpacity=1) {
      const opacity=ctx.globalAlpha;
      const size=Math.min(w,h)*MARK_SIZE*zoom;
      ctx.fillStyle=INK; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.font=`${size}px Arial, sans-serif`;
      for (let i=0;i<marks.length;i++) {
        const p=screen(marks[i]);
        if (p.x < -size || p.x>w+size || p.y < -size || p.y>h+size) continue;
        if (i===odd) {
          ctx.save(); drawCenteredMinus(p.x,p.y,size); ctx.restore();
        } else if (otherOpacity>0) {
          ctx.globalAlpha=opacity*otherOpacity; ctx.fillText('×',p.x,p.y); ctx.globalAlpha=opacity;
        }
      }
    }
    function revealMinusFont() {
      ctx.font='100px Arial, sans-serif';
      const m=ctx.measureText('−');
      const width=m.actualBoundingBoxLeft+m.actualBoundingBoxRight || 60;
      return 100*Math.min(w*.42,h*.65)/width;
    }
    function drawCenteredMinus(x,y,font) {
      ctx.font=`${font}px Arial, sans-serif`;
      ctx.textAlign='center'; ctx.textBaseline='alphabetic';
      const m=ctx.measureText('−');
      ctx.fillText('−',x+(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
        y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    }
    function drawSlots(t,returning) {
      const target=document.querySelector('.exit-slots')?.getBoundingClientRect();
      const end={x:target ? target.x+target.width/2 : w-38,y:target ? target.y+target.height/2 : h-60};
      const center={x:w/2,y:h/2};
      const travel=returning ? smooth(clamp(t/2.5,0,1)) : 0;
      const x=mix(center.x,end.x,travel),y=mix(center.y,end.y,travel);
      const font=mix(Math.min(w,h)*.16,15,travel);
      const spacing=font*.8;
      const write=returning ? 1 : smooth(clamp(t/1.6,0,1));
      const slotOpacity=returning ? 1 : smooth(clamp(t/.5,0,1));
      ctx.save(); ctx.globalAlpha=slotOpacity;
      ctx.fillStyle='#78857c'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.font=`600 ${font}px monospace`;
      slots.forEach((mark,i)=>{
        const sx=x+(i-.5)*spacing;
        ctx.fillText('_',sx,y+font*.42);
        if (mark && mark!=='−') ctx.fillText(mark,sx,y-font*.3);
      });
      ctx.restore();
      const minusIndex=slots.indexOf('−');
      if (minusIndex>=0) {
        const sx=x+(minusIndex-.5)*spacing;
        const startFont=revealMinusFont();
        ctx.save(); ctx.fillStyle=INK;
        drawCenteredMinus(mix(w/2,sx,write),mix(h/2,y-font*.3,write),mix(startFont,font,write));
        ctx.restore();
      }
    }
    function tick(now) {
      const dt=last ? Math.min(.06,(now-last)/1000) : 0; last=now;
      elapsed+=dt; phaseTime+=dt;
      ctx.clearRect(0,0,w,h);
      if (mode==='word-chase') {
        if (phase==='play') {
          steer(Math.exp(Math.min(elapsed/12,1)*Math.log(2.4/WORD_SCALE))); drawWords(1);
          const p=screen(wordPositions[odd]), size=wordSize();
          if (!intersectsViewport(p.x/w,p.y/h,size*1.5/w,size/(2*h))) { phase='retry'; phaseTime=0; }
          else if (elapsed>=12) { phase='success'; phaseTime=0; }
        }
        else {
          drawWords(1-smooth(clamp(phaseTime/.55,0,1)));
          if (phaseTime>.55) {
            if (phase==='success') { callbacks.current.onComplete(); return; }
            setup();
          }
        }
      } else if (phase==='play') {
        steer(Math.exp(Math.min(elapsed/30,1)*Math.log(8/MARK_SCALE)));
        drawMarks();
        if (elapsed>=30) {
          const p=screen(marks[odd]);
          if (intersectsViewport(p.x/w,p.y/h,MARK_SIZE*.35*Math.min(w,h)*zoom/w,MARK_SIZE*.5*Math.min(w,h)*zoom/h)) {
            auto={camera:{...camera},zoom}; phase='auto'; phaseTime=0;
          } else { phase='retry'; phaseTime=0; }
        }
      } else if (phase==='auto') {
        const t=smooth(clamp(phaseTime/4,0,1)),p=marks[odd];
        camera={x:mix(auto.camera.x,p.x,t),y:mix(auto.camera.y,p.y,t)};
        const finalZoom=revealMinusFont()/(MARK_SIZE*Math.min(w,h));
        zoom=auto.zoom*Math.pow(finalZoom/auto.zoom,t);
        drawMarks(1-smooth(clamp((t-.4)/.6,0,1)));
        if (t===1) { phase='hold'; phaseTime=0; }
      } else if (phase==='hold') {
        ctx.fillStyle=INK;
        drawCenteredMinus(w/2,h/2,revealMinusFont());
        if (phaseTime>=60) {
          slots=codeSlots(revealSlot(callbacks.current.found,'−'));
          canvas.parentElement.classList.add('finale-writing');
          callbacks.current.onReveal(); phase='write'; phaseTime=0;
        }
      } else if (phase==='write') {
        drawSlots(phaseTime,false);
        if (phaseTime>=2.3) { phase='return'; phaseTime=0; }
      } else if (phase==='return') {
        drawSlots(phaseTime,true);
        if (phaseTime>=2.5) { callbacks.current.onReturn(); return; }
      } else if (phase==='retry') {
        ctx.globalAlpha=1-smooth(clamp(phaseTime/.6,0,1)); drawMarks(); ctx.globalAlpha=1;
        if (phaseTime>=.6) setup();
      }
      frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(resize); observer.observe(canvas); resize();
    canvas.addEventListener('pointermove',move); canvas.addEventListener('pointerdown',click);
    frame=requestAnimationFrame(tick);
    return ()=>{ cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointermove',move); canvas.removeEventListener('pointerdown',click);
      canvas.parentElement?.classList.remove('finale-writing'); };
  },[mode]);
  return <canvas ref={ref} aria-label={mode==='word-chase' ? 'Select the different word' : 'Find the minus'} role="img"/>;
}
