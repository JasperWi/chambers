import { symbolCatalog } from './symbolCatalog.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const random=(a,b)=>a+Math.random()*(b-a);
const smooth=t=>t*t*(3-2*t);
function shuffled(items) {
  const copy=[...items];
  for (let i=copy.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
function assetCount(family) {
  const set=symbolCatalog[family];
  return set.normal.length+(set.odd ? 1 : 0);
}
export const ROUND_SECONDS=12;
export const WILD_ROUND_SECONDS=24;
export const PULSE_SECONDS=.8;
export const START_SYMBOL_SCALE=.52;
export function intersectsViewport(x,y,halfWidth=0,halfHeight=0) {
  return x+halfWidth>0 && x-halfWidth<1 && y+halfHeight>0 && y-halfHeight<1;
}
function roundCount(family) {
  return {bowl:65,cross:105,signed:15,spark:49,wild:29}[family];
}
// Conservative square bounds include the brief transition swell.
export function symbolsOverlap(a,b) {
  const radius=(a.size+b.size)*START_SYMBOL_SCALE*1.18/2+.003;
  return Math.abs(a.x-b.x)<radius && Math.abs(a.y-b.y)<radius;
}
function symbolSize(family) {
  if (family==='wild') return random(.035,.055);
  if (family==='signed') return random(.18,.24);
  if (family==='cross') return random(.012,.020);
  if (family==='spark') return random(.018,.031);
  return random(.015,.026);
}
const families=Object.keys(symbolCatalog);
let arrival=null;
export function saveStarArrival(points) { arrival=points; }
export function takeStarArrival() { const points=arrival; arrival=null; return points; }
export function peekStarArrival() { return arrival; }

export function starFamilyImage(family,normal,odd) {
  const set=symbolCatalog[family];
  return odd && set.odd ? set.odd : normal;
}

export function bowlLayout(points) {
  const normal=symbolCatalog.bowl.normal[0];
  return {family:'bowl',normal,points:points.map(p=>({...p,odd:false})),oddIndex:0};
}

export function arrivalPoints(stars,world,w,h) {
  const count=roundCount('bowl');
  const candidates=stars.map(star=>({star,p:world.projectStar(star,w,h)})).filter(({p})=>
    p && p.x/w>.20 && p.x/w<.80 && p.y/h>.20 && p.y/h<.80)
    .map(({star,p})=>({star,x:p.x/w,y:p.y/h}));
  const points=[];
  // Keep the landing symbols individually readable.
  for (const p of shuffled(candidates)) {
    if (points.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>.028)) points.push(p);
    if (points.length===count) break;
  }
  for (let tries=0;points.length<count && tries<10000;tries++) {
    const p={x:random(.20,.80),y:random(.20,.80)};
    if (points.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>.028)) points.push(p);
  }
  const eligible=points.map((p,i)=>({p,i})).filter(({p})=>p.x>.21 && p.x<.79 && p.y>.21 && p.y<.79);
  const oddIndex=eligible[Math.floor(Math.random()*eligible.length)]?.i ?? 0;
  const files=shuffled(symbolCatalog.bowl.normal);
  return points.map((p,i)=>{
    const nearest=Math.min(...points.filter((_,j)=>j!==i).map(q=>Math.hypot(p.x-q.x,p.y-q.y)));
    return {...p,file:files[i%files.length],odd:i===oddIndex,size:clamp(nearest*.48,.012,.024)};
  });
}

export class StarChasingWorld {
  constructor(points=null) {
    this.startPoints=points?.length ? points.map(p=>({...p})) : this.makePoints();
    this.aim={x:.5,y:.5}; this.family='bowl'; this.phase='play'; this.phaseTime=0;
    this.round=0; this.visited=new Set(['bowl']); this.finished=false; this.resetRound('bowl',this.startPoints);
  }
  makePoints() {
    return this.refillPoints([],'bowl');
  }
  refillPoints(points,family) {
    if (family==='signed') {
      const grid=[];
      for (let row=0;row<3;row++) for (let col=0;col<5;col++)
        grid.push({x:.26+col*.12,y:.38+row*.12,size:.18});
      return grid;
    }
    const wild=family==='wild';
    const low=wild ? .28 : .20, high=1-low;
    const count=roundCount(family);
    let best=[];
    // Retry crowded layouts if random placement gets stuck.
    for (let attempt=0;attempt<30;attempt++) {
      const result=[];
      const fits=p=>result.every(q=>!symbolsOverlap(p,q));
      for (const p of shuffled(points.filter(p=>p.x>=low && p.x<=high && p.y>=low && p.y<=high))) {
        if (result.length>=count) break;
        const candidate={...p,file:undefined,odd:false,size:symbolSize(family)};
        if (fits(candidate)) result.push(candidate);
      }
      for (let tries=0;result.length<count && tries<4000;tries++) {
        const p={x:random(low,high),y:random(low,high),size:symbolSize(family)};
        if (fits(p)) result.push(p);
      }
      if (result.length>best.length) best=result;
      if (best.length===count) break;
    }
    return best;
  }
  resetRound(family,points=null) {
    this.family=family;
    const set=symbolCatalog[family];
    this.points=(points||this.makePoints()).slice(0,roundCount(family)).map(p=>({...p}));
    const interior=this.points.map((p,i)=>({p,i}))
      .filter(({p})=>family==='signed' || (p.x>.21 && p.x<.79 && p.y>.21 && p.y<.79));
    const marked=this.points.findIndex(p=>p.odd);
    this.oddIndex=marked>=0 ? marked : interior[Math.floor(Math.random()*interior.length)]?.i ?? 0;
    const files=shuffled(set.normal);
    this.files=this.points.map((p,i)=>{
      if (family==='bowl' && set.normal.includes(p.file)) return p.file;
      if (i===this.oddIndex && set.odd) return set.odd;
      if (!files.length) files.push(...shuffled(set.normal));
      return files.pop();
    });
    this.zoom=1; this.camera={x:.5,y:.5}; this.time=0;
    this.phase='play'; this.phaseTime=0; this.nextFamily=null;
  }
  steer(x,y,w,h) { this.aim={x:clamp(x/w,0,1),y:clamp(y/h,0,1)}; }
  screenPoint(p) {
    return {x:.5+(p.x-this.camera.x)*this.zoom,y:.5+(p.y-this.camera.y)*this.zoom};
  }
  oddVisible() {
    const point=this.points[this.oddIndex], p=this.screenPoint(point);
    const {w,h}=this.viewport || {w:1,h:1};
    const size=point.size*Math.min(w,h)*this.zoom*START_SYMBOL_SCALE*(this.family==='spark' ? .5 : 1);
    return intersectsViewport(p.x,p.y,size/(2*w),size/(2*h));
  }
  beginPulse(failed) {
    this.failed=failed; this.phase='pulse-out'; this.phaseTime=0;
    const choices=families.filter(f=>!this.visited.has(f));
    this.nextFamily=failed ? 'bowl' : choices[Math.floor(Math.random()*choices.length)];
  }
  update(dt) {
    if (this.finished) return;
    dt=clamp(dt,0,.06);
    if (this.phase!=='play') {
      this.phaseTime+=dt;
      if (this.phaseTime>=PULSE_SECONDS/2) {
        if (this.phase==='pulse-out') {
          const next=this.nextFamily,failed=this.failed,old=this.points.map(p=>this.screenPoint(p));
          if (failed) this.visited=new Set(['bowl']);
          else this.visited.add(next);
          const retained=old.map((p,i)=>({...p,size:this.points[i].size,odd:false}))
            .filter(p=>p.x>.20 && p.x<.80 && p.y>.20 && p.y<.80);
          this.resetRound(next,failed ? this.startPoints : this.refillPoints(retained,next));
          this.phase='pulse-in'; this.phaseTime=0; this.failed=failed;
        } else { this.phase='play'; this.phaseTime=0; this.round+=this.failed ? 0 : 1; }
      }
      return;
    }
    this.time+=dt;
    const zoomLimit=(this.family==='wild' ? 4 : 2.15)/START_SYMBOL_SCALE;
    const duration=this.family==='wild' ? WILD_ROUND_SECONDS : ROUND_SECONDS;
    const nextZoom=Math.exp(Math.log(zoomLimit)*Math.min(this.time/duration,1));
    const step=1/this.zoom-1/nextZoom;
    this.camera.x+=(this.aim.x-.5)*step;
    this.camera.y+=(this.aim.y-.5)*step;
    const edge=.5/nextZoom;
    this.camera.x=clamp(this.camera.x,edge,1-edge);
    this.camera.y=clamp(this.camera.y,edge,1-edge);
    this.zoom=nextZoom;
    if (!this.oddVisible()) this.beginPulse(true);
    else if (this.time>=duration) {
      if (this.visited.size===families.length) this.finished=true;
      else this.beginPulse(false);
    }
  }
  pulseScale() {
    if (this.phase==='play') return 1;
    const t=clamp(this.phaseTime/(PULSE_SECONDS/2),0,1);
    if (this.phase==='pulse-in') return Math.max(.001,smooth(t));
    const swell=.22;
    if (t<swell) return 1+.18*smooth(t/swell);
    return 1.18*(1-smooth((t-swell)/(1-swell)));
  }
  symbolOpacity() {
    if (this.phase==='play') return 1;
    const t=clamp(this.phaseTime/(PULSE_SECONDS/2),0,1);
    return this.phase==='pulse-out' ? 1-smooth(clamp((t-.22)/.78,0,1)) : smooth(t);
  }
  imageFor(index) {
    return this.files[index];
  }
  flipped(index) { return this.family==='bowl' && index===this.oddIndex; }
}
