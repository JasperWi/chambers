import React from 'react';
import { nodes } from './engine';
import { dispatch, useGame } from './store';
import { Glyph } from './Glyph';
import { ExitSlots } from './ExitSlots';
import { TraceCanvas } from './TraceCanvas';
import { InwardMazeCanvas } from './InwardMazeCanvas';
import { FlyoverCanvas } from './FlyoverCanvas';
import { StarChasingCanvas } from './StarChasingCanvas';
import { FinaleCanvas } from './FinaleCanvas';
import { beginStartFade } from './startFade';
import { saveStarArrival } from './starChasing';

export function Game() {
  const state = useGame(), node = nodes[state.node];
  const controls=<ExitSlots found={state.discoveries} onReset={()=>dispatch({type:'reset'})}/>;
  if (state.completed || node.kind === 'end') return <main className="blank-screen">{controls}</main>;
  if (node.kind === 'flyover') return <main className="trace-screen">
    <FlyoverCanvas onComplete={points=>{ saveStarArrival(points); dispatch({type:'complete'}); }}/>{controls}
  </main>;
  if (node.kind === 'star-chasing') return <main className="trace-screen">
    <StarChasingCanvas key={state.runId ?? 0} onComplete={()=>dispatch({type:'complete'})}/>{controls}
  </main>;
  if (node.kind==='word-chase' || node.kind==='minus-chase') return <main className="trace-screen">
    <FinaleCanvas key={node.kind+'-'+(state.runId ?? 0)} mode={node.kind} found={state.discoveries}
      onComplete={()=>dispatch({type:'complete'})} onReveal={()=>dispatch({type:'discover-minus'})}
      onReturn={()=>{ beginStartFade(); dispatch({type:'reset'}); }}/>{controls}
  </main>;
  if (node.kind === 'inward') return <main className="trace-screen">
    <InwardMazeCanvas key={'inward-'+(state.runId ?? 0)} onExit={port=>dispatch({type:'exit',port})}/>
    {controls}
  </main>;
  if (node.kind === 'labyrinth') return <main className="trace-screen">
    <TraceCanvas key={'labyrinth-'+(state.runId ?? 0)} mode="labyrinth" onComplete={() => dispatch({type:'complete'})}/>
    {controls}
  </main>;
  if (node.kind === 'trace') return <main className="trace-screen">
    <TraceCanvas key={state.runId ?? 0} onComplete={() => dispatch({type:'complete'})}/>
    {controls}
  </main>;
  return <main id="game">
    {node.items && <div className="riddle">{node.items.map((v,i) => <div className="tile" key={i}><Glyph kind={node.kind} value={v}/></div>)}<div className="tile"><Glyph kind="missing"/></div></div>}
    <div className="answers">{node.options.map((v,i) => <button key={i} aria-label={'Option ' + (i+1)} onClick={() => dispatch({type:'choose',index:i})}><Glyph kind={node.kind} value={v}/></button>)}</div>
    {controls}
  </main>;
}

