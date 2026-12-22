import { Stage } from './Stage.js';

export class Rotation extends Stage {
  constructor() { super('orbit', 'rotate', [180,270,90], [0,90,180], 1); }
}
