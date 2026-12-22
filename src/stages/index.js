import { ArrowTrace } from './ArrowTrace.js';
import { LabyrinthRun } from './LabyrinthRun.js';
import { InwardMaze } from './InwardMaze.js';
import { Finish } from './Finish.js';
import { Stage } from './Stage.js';
import { Flyover } from './Flyover.js';
import { StarChasing } from './StarChasing.js';
import { WordChase } from './WordChase.js';
import { MinusChase } from './MinusChase.js';

const stages = [new ArrowTrace(), new LabyrinthRun(), new InwardMaze(), new Flyover(), new StarChasing(), new WordChase(), new MinusChase(), new Finish(),
  new Stage('upper-exit','end'), new Stage('lower-exit','end')];
export const nodes = Object.fromEntries(stages.map(stage => [stage.id, stage]));
