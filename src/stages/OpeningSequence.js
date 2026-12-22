import { Stage } from './Stage.js';

export class OpeningSequence extends Stage {
  constructor() { super('start', 'sequence', [2,4,5], [1,2,3], 1); }
}
