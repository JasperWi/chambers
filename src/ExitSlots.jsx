import React from 'react';
import { ControlIcon } from './Glyph';
import { codeSlots } from './codeSlots';

// Set the final two characters here. Upper and lower exits reveal their respective slots.
export const solution='7−';
export function ExitSlots({found={},onReset}) {
  return <div className="skull-controls">
    <button className="death-control" aria-label="Give up and restart" onClick={onReset}><ControlIcon/></button>
    <div className="exit-slots" aria-label="Discovered characters">
      {codeSlots(found).map((mark,i)=><span className="code-slot" key={i}>
        <span className="code-mark">{mark || '\u00a0'}</span><span>_</span>
      </span>)}
    </div>
  </div>;
}
