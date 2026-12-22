import { symbolCatalog } from './symbolCatalog.js';

const images=new Map();
export function loadSymbol(file) {
  if (!file) return null;
  if (!images.has(file)) {
    const image=new Image();
    image.src=(import.meta.env?.BASE_URL || '/')+'assets/'+file;
    images.set(file,image);
  }
  return images.get(file);
}
export function preloadSymbols() {
  for (const set of Object.values(symbolCatalog)) {
    for (const file of set.normal) loadSymbol(file);
    if (set.odd) loadSymbol(set.odd);
  }
}
export function paintSymbol(ctx,file,x,y,size,flipped=false,opacity=1) {
  const image=loadSymbol(file);
  if (!image?.naturalWidth || size<=0 || opacity<=0) return;
  const ratio=image.naturalWidth/image.naturalHeight;
  const w=ratio>=1 ? size : size*ratio,h=ratio>=1 ? size/ratio : size;
  ctx.save(); ctx.globalAlpha=opacity; ctx.translate(x,y);
  if (flipped) ctx.scale(1,-1);
  ctx.drawImage(image,-w/2,-h/2,w,h); ctx.restore();
}
