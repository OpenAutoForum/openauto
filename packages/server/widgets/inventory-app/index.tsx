import { createRoot } from 'react-dom/client';
import '../shared/main.css';
import { IntlWrapper } from '../shared/i18n/index.js';
import { MCPAppProvider } from '../shared/index.js';
import InventoryApp from './app/InventoryApp.js';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element not found');

createRoot(rootElement).render(
	<MCPAppProvider name="inventory-app">
		<IntlWrapper>
			<InventoryApp />
		</IntlWrapper>
	</MCPAppProvider>,
);
