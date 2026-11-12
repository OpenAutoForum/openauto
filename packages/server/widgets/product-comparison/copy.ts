import { useLocale } from '../shared/hooks/use-display-mode.js';

const copy = {
	'en-US': {
		loading: 'Loading comparison…',
		empty: 'No vehicles to compare',
		select: 'Select 2–5 vehicles to compare side by side.',
		vehicle: 'Vehicle',
		vehicles: 'Vehicles',
		subtitle: 'Side-by-side comparison',
		left: 'Scroll left',
		right: 'Scroll right',
		image: 'No image',
		inventory: 'View inventory',
		price: 'Reference price',
	},
	'pt-BR': {
		loading: 'Carregando comparação…',
		empty: 'Nenhum veículo para comparar',
		select: 'Selecione de 2 a 5 veículos para comparar.',
		vehicle: 'Veículo',
		vehicles: 'Veículos',
		subtitle: 'Comparação lado a lado',
		left: 'Rolar à esquerda',
		right: 'Rolar à direita',
		image: 'Imagem indisponível',
		inventory: 'Ver estoque',
		price: 'Preço de referência',
	},
	'es-MX': {
		loading: 'Cargando comparación…',
		empty: 'No hay vehículos para comparar',
		select: 'Selecciona de 2 a 5 vehículos para comparar.',
		vehicle: 'Vehículo',
		vehicles: 'Vehículos',
		subtitle: 'Comparación lado a lado',
		left: 'Desplazar a la izquierda',
		right: 'Desplazar a la derecha',
		image: 'Imagen no disponible',
		inventory: 'Ver inventario',
		price: 'Precio de referencia',
	},
};
export function useComparisonCopy() {
	const locale = useLocale();
	return { locale, text: copy[locale as keyof typeof copy] ?? copy['en-US'] };
}
/** Only explicit markets override the legacy USD catalog currency. */
export function formatComparisonPrice(value: number, locale: string, currency = 'USD') {
	return new Intl.NumberFormat(locale, {
		style: 'currency',
		currency,
		maximumFractionDigits: 2,
	}).format(value);
}
export function getComparisonCurrency() {
	return typeof window === 'undefined'
		? 'USD'
		: ((
				window as unknown as {
					__OPEN_AUTO_CONFIG__?: { market?: { currency?: string } };
				}
			).__OPEN_AUTO_CONFIG__?.market?.currency ?? 'USD');
}
