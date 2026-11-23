import type { SchedulerWidget } from './scheduler-fixtures.js';
import { market, testBrand } from './test-brand.js';

const params = new URLSearchParams(location.search);
// Set deployment config before the actual entrypoint and its IntlWrapper load.
Object.assign(window, {
	__OPEN_AUTO_CONFIG__: {
		defaultLocale: 'pt-BR',
		market,
		...(params.get('brand') === 'testmotors' ? { brand: testBrand } : {}),
		...(params.has('forcedLocale') ? { locale: params.get('forcedLocale') } : {}),
	},
});
const widget = params.get('widget') as SchedulerWidget;
const entries = {
	'product-comparison': () => import('../../widgets/product-comparison/index.js'),
	'booking-wizard': () => import('../../widgets/booking-wizard/index.js'),
	'update-wizard': () => import('../../widgets/update-wizard/index.js'),
	'cancellation-wizard': () => import('../../widgets/cancellation-wizard/index.js'),
	'vehicle-list': () => import('../../widgets/vehicle-list/index.js'),
	'service-list': () => import('../../widgets/service-list/index.js'),
	'dealer-list': () => import('../../widgets/dealer-list/index.js'),
};
if (!entries[widget]) throw new Error(`Unknown scheduler widget: ${widget}`);
if (params.get('built') === '1') {
	const stylesheet = document.createElement('link');
	stylesheet.rel = 'stylesheet';
	stylesheet.href = `/__built/${widget}.css`;
	document.head.append(stylesheet);
	const builtEntry = `/__built/${widget}.js`;
	await import(/* @vite-ignore */ builtEntry);
} else await entries[widget]();
