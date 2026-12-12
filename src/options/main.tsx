import { render } from 'preact';
import '../ui/fonts';
import '../styles/app.css';
import { createPageLogger } from '../ui/hooks';
import { App } from './App';

createPageLogger('options').debug('Page d’options ouverte');

const root = document.getElementById('app');
if (!root) throw new Error('Élément #app introuvable.');
render(<App />, root);
