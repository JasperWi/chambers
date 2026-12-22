import React from 'react';
const positions = [[50,50],[28,28],[72,72],[72,28],[28,72],[50,20],[50,80]];
export function Glyph({ kind, value }) {
  let shape;
  if (kind === 'rotate') shape = <g transform={`rotate(${value} 50 50)`}><path d="M50 12 L79 48 H61 V85 H39 V48 H21 Z" fill="currentColor"/></g>;
  else if (kind === 'odd') shape = value ? <path d="M50 12 L88 80 H12 Z" fill="currentColor"/> : <circle cx="50" cy="50" r="31" fill="currentColor"/>;
  else if (kind === 'choice') shape = value === 'ring' ? <><circle cx="50" cy="50" r="29" stroke="currentColor" strokeWidth="8"/><circle cx="75" cy="30" r="9" fill="currentColor"/></> : <path d="M15 78 H38 V55 H60 V32 H85" stroke="currentColor" strokeWidth="9" strokeLinejoin="round"/>;
  else if (kind === 'missing') shape = [30,50,70].map(x => <circle key={x} cx={x} cy="50" r="5" fill="currentColor"/>);
  else if (kind === 'end') shape = <><circle cx="50" cy="50" r="39" stroke="currentColor" strokeWidth="5"/><path d="M27 51 L43 67 L75 33" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/></>;
  else {
    const p = value === 1 ? [[50,50]] : value === 2 ? [[30,30],[70,70]] : value === 3 ? [[25,70],[50,30],[75,70]] : value === 4 ? [[28,28],[72,28],[28,72],[72,72]] : value === 5 ? [[28,28],[72,28],[50,50],[28,72],[72,72]] : positions.slice(1,value+1);
    shape = p.map(([x,y]) => <circle key={x+','+y} cx={x} cy={y} r="9" fill="currentColor"/>);
  }
  return <svg viewBox="0 0 100 100" aria-hidden="true" fill="none">{shape}</svg>;
}
export function ControlIcon() {
  return <svg viewBox="0 0 100 100" aria-hidden="true" fill="none">
    <path d="M25 57 C17 50 17 34 25 24 C36 9 64 9 75 24 C83 34 83 50 75 57 L66 63 V78 H34 V63 Z" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"/>
    <circle cx="37" cy="42" r="7" fill="currentColor"/>
    <circle cx="63" cy="42" r="7" fill="currentColor"/>
    <path d="M50 49 L44 59 H56 Z" fill="currentColor"/>
    <path d="M43 69 V78 M57 69 V78" stroke="currentColor" strokeWidth="4"/>
  </svg>;
}

