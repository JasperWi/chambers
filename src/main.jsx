import React from 'react';
import { createRoot } from 'react-dom/client';
import { Game } from './Game';
import { Debug } from './Debug';
import '../style.css';
createRoot(document.getElementById('root')).render(<React.StrictMode>{location.pathname.endsWith('/debug.html') ? <Debug/> : <Game/>}</React.StrictMode>);
