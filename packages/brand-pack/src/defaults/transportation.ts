import type { TransportOption } from '../data-types.js';

// ============================================
// Translations for pt-BR
// ============================================

type TransportTranslation = {
	name: string;
	comments: string;
};

const TRANSPORT_TRANSLATIONS_PT_BR: Record<string, TransportTranslation> = {
	'own-ride': {
		name: 'Transporte Próprio',
		comments: 'Vou providenciar meu próprio transporte',
	},
	loaner: {
		name: 'Veículo de Cortesia',
		comments: 'Veículo de cortesia gratuito enquanto seu carro está em manutenção',
	},
	shuttle: {
		name: 'Serviço de Transporte',
		comments: 'Serviço de transporte gratuito em um raio de 16 km da concessionária',
	},
	valet: {
		name: 'Busca e Entrega',
		comments: 'Buscamos seu veículo e entregamos de volta quando o serviço estiver concluído',
	},
};

const TRANSPORT_TRANSLATIONS_ES: Record<string, TransportTranslation> = {
	'own-ride': {
		name: 'Transporte Propio',
		comments: 'Yo me encargaré de mi propio transporte',
	},
	loaner: {
		name: 'Vehículo de Cortesía',
		comments: 'Vehículo de cortesía sin costo mientras su auto recibe servicio',
	},
	shuttle: {
		name: 'Servicio de Traslado',
		comments: 'Servicio de traslado sin costo en un radio de 16 km de la agencia',
	},
	valet: {
		name: 'Recolección y Entrega',
		comments: 'Recogemos su vehículo y se lo entregamos cuando el servicio esté terminado',
	},
};

/**
 * Localize a transportation option based on locale.
 * Returns translated strings for pt and es locales, original (English) for others.
 */
export function localizeTransport(option: TransportOption, locale: string): TransportOption {
	const table = locale.startsWith('pt')
		? TRANSPORT_TRANSLATIONS_PT_BR
		: locale.startsWith('es')
			? TRANSPORT_TRANSLATIONS_ES
			: undefined;
	const translation = table?.[option.code];
	if (!translation) {
		return option;
	}

	return {
		...option,
		name: translation.name,
		comments: translation.comments,
	};
}

/**
 * Localize an array of transportation options.
 */
export function localizeTransportOptions(options: TransportOption[], locale: string): TransportOption[] {
	return options.map((o) => localizeTransport(o, locale));
}

export const transportOptions: TransportOption[] = [
	{
		code: 'own-ride',
		name: 'Own Ride',
		isValet: false,
		isLoanerAvailable: false,
		enabled: true,
		comments: 'I will arrange my own transportation',
	},
	{
		code: 'loaner',
		name: 'Loaner Vehicle',
		isValet: false,
		isLoanerAvailable: true,
		enabled: true,
		comments: 'Complimentary loaner vehicle while your car is being serviced',
	},
	{
		code: 'shuttle',
		name: 'Shuttle Service',
		isValet: false,
		isLoanerAvailable: false,
		enabled: true,
		comments: 'Complimentary shuttle service within 10 miles of dealership',
	},
	{
		code: 'valet',
		name: 'Valet Pickup & Delivery',
		isValet: true,
		isLoanerAvailable: false,
		enabled: true,
		comments: 'We pick up your vehicle and deliver it back when service is complete',
	},
];
