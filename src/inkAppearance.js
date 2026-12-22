import { safeInkScale } from './mazeBarriers.js';

const tints=new WeakMap();
export function inkAppearance(image,point,baseScale,distance,isSource=false) {
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  // The source tile contains transparent padding around its five stamps.
  const radius=isSource ? 32 : Math.hypot(width,height)/2;
  // Trail centers stop at the wall clearance. Preserve the brush size there.
  const scale=isSource ? Math.min(baseScale*1.2,safeInkScale(radius,distance)) : baseScale*1.2;
  const level=Math.round(Math.max(0,Math.min(1,1-distance/20))*7);
  if (!level) return {image,scale,width:width*scale,height:height*scale};
  let variants=tints.get(image);
  if (!variants) { variants=[]; tints.set(image,variants); }
  if (!variants[level]) {
    const tile=document.createElement('canvas'); tile.width=width; tile.height=height;
    const ctx=tile.getContext('2d'); ctx.drawImage(image,0,0);
    ctx.globalCompositeOperation='source-atop'; ctx.globalAlpha=level/7*.8;
    ctx.fillStyle='#88502c'; ctx.fillRect(0,0,width,height); variants[level]=tile;
  }
  return {image:variants[level],scale,width:width*scale,height:height*scale};
}
