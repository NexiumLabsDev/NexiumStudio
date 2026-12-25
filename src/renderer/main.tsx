import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/manrope';
import '@xterm/xterm/css/xterm.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isMac } from './lib/bridge';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/sidebar.css';
import './styles/editor.css';
import './styles/panel.css';
import './styles/overlay.css';
import './styles/pages.css';

document.documentElement.classList.toggle('mac', isMac);
createRoot(document.getElementById('root')!).render(<App />);
