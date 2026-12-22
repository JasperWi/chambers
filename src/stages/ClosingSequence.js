import { Stage } from './Stage.js';

export class ClosingSequence extends Stage {
  constructor() { super('gate', 'sequence', [7,8,10], [2,4,6], 1); }
}
