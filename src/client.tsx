import { hydrateRoot } from 'react-dom/client';
import { App } from './App';
import './app.css';

const root = document.getElementById('root');
const data = document.getElementById('listing')?.textContent;
if (root && data) {
	hydrateRoot(root, <App listing={JSON.parse(data)} />);
}
