let departingDots=null;

export function saveMazeDeparture(dots) {
  departingDots=dots.map(({x,y,size,image,phase})=>({x,y,size,image,phase}));
}

export function takeMazeDeparture() {
  const dots=departingDots;
  departingDots=null;
  return dots;
}

export function departingPosition(dot,progress,width,height) {
  const cx=width/2,cy=height/2,dx=dot.x-cx,dy=dot.y-cy;
  const length=Math.hypot(dx,dy);
  const angle=length>.01 ? Math.atan2(dy,dx) : (dot.phase||0);
  const distance=(Math.hypot(width,height)+100)*progress**3;
  return {x:dot.x+Math.cos(angle)*distance,y:dot.y+Math.sin(angle)*distance};
}
