import { render } from 'preact';
import '../ui/fonts';
import '../styles/app.css';
import { createPageLogger } from '../ui/hooks';
import { Popup } from './Popup';

createPageLogger('popup').debug('Popup ouvert');

const root = document.getElementById('app');
if (!root) throw new Error('Élément #app introuvable.');
render(<Popup />, root);
