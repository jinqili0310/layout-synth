import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { TipLayer } from './ui/Tip';
import './ui/app.css';
import './ui/panels.css';
import './ui/items.css';
import './ui/space.css';
import './ui/sideResize.css';
import './ui/canvas.css';
import './ui/menuEditor.css';
import './ui/picker.css';
import './ui/page.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing from index.html');
createRoot(root).render(<StrictMode><App /><TipLayer /></StrictMode>);
