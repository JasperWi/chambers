import React from 'react';
import { nodes, connections } from './engine';
import { dispatch, useGame } from './store';

const preferred = {'arrow-trace':[360,70],'labyrinth-run':[360,185],'inward-maze':[360,300],end:[360,415]};
function positions() {
  const result = {};
  let extra = 0;
  for (const id of Object.keys(nodes)) {
    if (preferred[id]) result[id] = preferred[id];
    else { result[id] = [180 + (extra % 2) * 360, 602 + Math.floor(extra / 2) * 90]; extra++; }
  }
  return result;
}

export function Debug() {
  const s = useGame(), visited = new Set([...s.history,s.node]), coords = positions();
  const height = Math.max(555, ...Object.values(coords).map(([,y]) => y + 43));
  return <main className="debug">
    <h1>Glyph debugger</h1><p><a href="./index.html" target="_blank" rel="noopener">Open game ↗</a></p>
    <section className="panel"><h2>Decision graph</h2><div className="graph">
      <svg viewBox={`0 0 720 ${height}`} xmlns="http://www.w3.org/2000/svg">
        <defs><marker id="arr" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#66758d"/></marker></defs>
        {Object.entries(connections).flatMap(([id,ports]) => Object.entries(ports).map(([port,next]) => {
          if (!coords[id] || !coords[next]) return null;
          const [x,y] = coords[id], [a,b] = coords[next];
          return <path key={id+':'+port} d={`M${x} ${y+22} L${a} ${b-23}`} stroke="#66758d" strokeWidth="2" markerEnd="url(#arr)"><title>{port}</title></path>;
        }))}
        {Object.entries(coords).map(([id,[x,y]]) => <g key={id}>
          <rect x={x-60} y={y-22} width="120" height="44" rx="10" fill={s.node===id ? '#18765e' : visited.has(id) ? '#283e47' : '#1a2130'} stroke={s.node===id ? '#69e0c0' : '#48546a'}/>
          <text x={x} y={y+5} textAnchor="middle" fill="#e5e9f4" fontSize="15">{nodes[id].name ?? id}</text>
        </g>)}
      </svg>
    </div></section>
    <section className="panel"><h2>Current state</h2><p>Node: <strong>{s.node}</strong> · Type: {nodes[s.node].kind}</p>
      <p>Path: {[...s.history,s.node].join(' → ')}</p><pre>{JSON.stringify(nodes[s.node],null,2)}</pre>
      <label>Jump to stage <select value={s.node} onChange={e => dispatch({type:'jump',node:e.target.value})}>{Object.keys(nodes).map(id => <option key={id} value={id}>{id}</option>)}</select></label> <button onClick={() => dispatch({type:'jump',node:s.node})}>Replay stage</button> <button onClick={() => dispatch({type:'back'})}>Back</button> <button onClick={() => dispatch({type:'reset'})}>Reset</button>
      {nodes[s.node].kind==='star-chasing' && <button onClick={()=>dispatch({type:'complete'})}>Complete Star Chasing</button>}
    </section>
    <section className="panel"><h2>Working memory</h2><pre>{JSON.stringify(s.memory ?? {},null,2)}</pre></section>
    <section className="panel"><h2>Attempts</h2><pre>{JSON.stringify(s.moves,null,2)}</pre></section>
  </main>;
}



