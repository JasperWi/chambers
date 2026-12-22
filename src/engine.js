import { nodes } from './stages/index.js';
import { connections, startStage } from './connections.js';
export { nodes, connections };

export const initial = () => ({
  node: startStage, history: [], moves: [], memory: {}, memoryHistory: [], completed: false
});

export function transition(state, action) {
  const memory = state.memory ?? {};
  const memoryHistory = state.memoryHistory ?? [];
  if (action.type === 'reset') return { ...initial(), runId: (state.runId ?? 0) + 1 };
  if (action.type === 'jump' && nodes[action.node]) return { ...initial(), node: action.node, runId: (state.runId ?? 0) + 1 };
  if (action.type === 'exit' && nodes[state.node]?.kind==='inward' && ['top','bottom'].includes(action.port)) {
    const to=connections[state.node]?.[action.port];
    if (!nodes[to]) return state;
    return {...state,node:to,history:[...state.history,state.node],memoryHistory:[...memoryHistory,{...memory}],
      moves:[...state.moves,{from:state.node,to,port:action.port,ok:true}]};
  }
  if (action.type === 'complete' && ['trace','labyrinth','flyover','star-chasing','word-chase','minus-chase'].includes(nodes[state.node]?.kind)) {
    const to = connections[state.node]?.solved;
    if (to && !nodes[to]) throw new Error('Unknown stage: ' + to);
    return { ...state, node: to ?? state.node, completed: !to,
      history: to ? [...state.history, state.node] : state.history,
      memoryHistory: to ? [...memoryHistory, { ...memory }] : memoryHistory,
      memory: { ...memory, ...nodes[state.node].writeMemory(memory, 0) },
      moves: [...state.moves, { from: state.node, to: to ?? state.node, ok: true }] };
  }
  if (action.type === 'back') {
    if (!state.history.length) return state;
    const history = [...state.history], node = history.pop();
    const snapshots = [...memoryHistory];
    return { ...state, node, history, memory: snapshots.pop() ?? {}, memoryHistory: snapshots,
      completed: false, moves: [...state.moves, { from: state.node, to: node, back: true }] };
  }
  if (action.type !== 'choose' || state.completed) return state;
  const stage = nodes[state.node], index = action.index;
  if (!stage || !Number.isInteger(index) || index < 0 || index >= stage.options.length) return state;
  const ok = stage.accepts(index, memory);
  if (!ok) return { ...state, moves: [...state.moves, { from: state.node, choice: index, ok, to: state.node }] };

  const port = stage.kind === 'choice' ? index : 'solved';
  const next = connections[state.node]?.[port];
  if (next && !nodes[next]) throw new Error('Unknown stage: ' + next);
  const updatedMemory = { ...memory, ...stage.writeMemory(memory, index) };
  const to = next ?? state.node;
  return { ...state, node: to,
    history: next ? [...state.history, state.node] : state.history,
    memory: updatedMemory,
    memoryHistory: next ? [...memoryHistory, { ...memory }] : memoryHistory,
    completed: !next,
    moves: [...state.moves, { from: state.node, choice: index, ok, to }] };
}


