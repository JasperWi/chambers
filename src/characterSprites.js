import files from 'virtual:character-assets';
import { spriteGroups } from './follower';

const {groups,fallback}=spriteGroups(files);
const loaded=new Map();
function load(file) {
  if (!loaded.has(file)) {
    const image=new Image();
    image.src=import.meta.env.BASE_URL+'assets/'+encodeURIComponent(file);
    loaded.set(file,image);
  }
  return loaded.get(file);
}
export function preloadCharacters() {
  for (const file of files) load(file);
}
export function characterFrame(direction,elapsed) {
  const frames=groups[direction]?.length ? groups[direction].map(f=>f.file) : fallback.length ? fallback : Object.values(groups).flat().map(f=>f.file);
  if (!frames.length) return null;
  return load(frames[Math.floor(elapsed*9)%frames.length]);
}

