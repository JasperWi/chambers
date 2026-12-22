export const startStage = 'arrow-trace';
export const connections = {
  'arrow-trace': { solved: 'labyrinth-run' },
  'labyrinth-run': { solved: 'inward-maze' },
  'inward-maze': { top: 'flyover', bottom: 'lower-exit' },
  'flyover': { solved: 'star-chasing' },
  'star-chasing': { solved: 'word-chase' },
  'word-chase': { solved: 'minus-chase' },
  'minus-chase': { solved: 'upper-exit' }
};
