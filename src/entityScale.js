export const ENTITY_SCALE=.72;

// Compress variation in splatter dimensions while preserving aspect ratio.
export function bloodScale(width,height) {
  const longest=Math.max(width,height,1);
  const target=Math.max(10,Math.min(20,14+(longest-20)*.28));
  return target/longest;
}
