import { useSyncExternalStore } from 'react';
import { initial, nodes, transition } from './engine';
import { revealSlot } from './codeSlots';
const key = 'glyph-state-v1';
const discoveryKey = 'glyph-exits-v2';
function discoveries() {
  try {
    const saved=JSON.parse(localStorage.getItem(discoveryKey));
    if (saved) return saved;
    const old=JSON.parse(localStorage.getItem('glyph-exits-v1')) || {};
    return old.bottom ? {bottom:true} : {};
  } catch { return {}; }
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(key));
    return s && nodes[s.node] && Array.isArray(s.history) && Array.isArray(s.moves) ? { ...initial(), ...s } : initial();
  } catch { return initial(); }
}
let state = {...load(), discoveries:discoveries()};
const listeners = new Set();
const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => state;
function notify() { listeners.forEach(fn => fn()); }
window.addEventListener('storage', e => { if (e.key === key || e.key === discoveryKey || e.key === null) { state = {...load(),discoveries:discoveries()}; notify(); } });
export function dispatch(action) {
  const found=state.discoveries;
  const next=transition(state, action);
  let updated=found;
  if (action.type==='exit' && action.port==='bottom' && next.node!==state.node)
    updated=revealSlot({...found,bottom:true},'7');
  if (action.type==='discover-minus' && state.node==='minus-chase')
    updated=revealSlot({...found,minus:true},'−');
  state={...next,discoveries:updated};
  try { localStorage.setItem(discoveryKey,JSON.stringify(updated)); } catch {}
  try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
  notify();
}
export const useGame = () => useSyncExternalStore(subscribe, snapshot);

