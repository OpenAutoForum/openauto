import type { Service } from '../data-types.js';

// ============================================
// Translations for pt-BR
// ============================================

type ServiceTranslation = {
	opCodeDescription: string;
	serviceOperationsDescription: string;
};

const SERVICE_TRANSLATIONS_PT_BR: Record<string, ServiceTranslation> = {
	'SVC-001': {
		opCodeDescription: 'Troca de Óleo Sintético',
		serviceOperationsDescription: 'Troca de óleo sintético completa com substituição do filtro e inspeção multiponto',
	},
	'SVC-002': {
		opCodeDescription: 'Rodízio e Balanceamento de Pneus',
		serviceOperationsDescription: 'Rodízio de todos os quatro pneus e balanceamento para desgaste uniforme',
	},
	'SVC-003': {
		opCodeDescription: 'Inspeção do Sistema de Freios',
		serviceOperationsDescription: 'Inspeção completa das pastilhas de freio, discos e níveis de fluido',
	},
	'SVC-004': {
		opCodeDescription: 'Inspeção Multiponto do Veículo',
		serviceOperationsDescription: 'Inspeção abrangente de 27 pontos cobrindo todos os principais sistemas do veículo',
	},
	'SVC-005': {
		opCodeDescription: 'Troca do Filtro de Ar do Motor',
		serviceOperationsDescription: 'Substituição do filtro de ar do motor por filtro de qualidade',
	},
	'SVC-006': {
		opCodeDescription: 'Troca do Filtro de Ar-Condicionado',
		serviceOperationsDescription: 'Substituição do filtro de ar da cabine para melhor qualidade do ar',
	},
	'SVC-007': {
		opCodeDescription: 'Teste e Verificação da Bateria',
		serviceOperationsDescription: 'Diagnóstico completo da bateria incluindo teste de carga e inspeção dos terminais',
	},
	'SVC-008': {
		opCodeDescription: 'Alinhamento das Quatro Rodas',
		serviceOperationsDescription: 'Alinhamento de precisão das quatro rodas usando equipamento computadorizado',
	},
};

// ============================================
// Translations for Spanish (es-MX and other es-* locales)
// ============================================

const SERVICE_TRANSLATIONS_ES: Record<string, ServiceTranslation> = {
	'SVC-001': {
		opCodeDescription: 'Cambio de Aceite Sintético',
		serviceOperationsDescription: 'Cambio completo de aceite sintético con reemplazo de filtro e inspección multipunto',
	},
	'SVC-002': {
		opCodeDescription: 'Rotación y Balanceo de Llantas',
		serviceOperationsDescription: 'Rotación de las cuatro llantas y balanceo para un desgaste uniforme',
	},
	'SVC-003': {
		opCodeDescription: 'Inspección del Sistema de Frenos',
		serviceOperationsDescription: 'Inspección completa de balatas, discos y niveles de líquido de frenos',
	},
	'SVC-004': {
		opCodeDescription: 'Inspección Multipunto del Vehículo',
		serviceOperationsDescription:
			'Inspección integral de 27 puntos que cubre todos los sistemas principales del vehículo',
	},
	'SVC-005': {
		opCodeDescription: 'Cambio de Filtro de Aire del Motor',
		serviceOperationsDescription: 'Reemplazo del filtro de aire del motor por un filtro de calidad',
	},
	'SVC-006': {
		opCodeDescription: 'Cambio de Filtro de Aire de Cabina',
		serviceOperationsDescription: 'Reemplazo del filtro de aire de cabina para mejorar la calidad del aire',
	},
	'SVC-007': {
		opCodeDescription: 'Prueba y Revisión de Batería',
		serviceOperationsDescription: 'Diagnóstico completo de la batería con prueba de carga e inspección de terminales',
	},
	'SVC-008': {
		opCodeDescription: 'Alineación de las Cuatro Ruedas',
		serviceOperationsDescription: 'Alineación de precisión de las cuatro ruedas con equipo computarizado',
	},
};

/**
 * Localize a service operation based on locale.
 * Returns translated strings for pt and es locales, original (English) for others.
 */
export function localizeService(service: Service, locale: string): Service {
	const table = locale.startsWith('pt')
		? SERVICE_TRANSLATIONS_PT_BR
		: locale.startsWith('es')
			? SERVICE_TRANSLATIONS_ES
			: undefined;
	const translation = table?.[service.opCodeID];
	if (!translation) {
		return service;
	}

	return {
		...service,
		opCodeDescription: translation.opCodeDescription,
		serviceOperationsDescription: translation.serviceOperationsDescription,
	};
}

/**
 * Localize an array of service operations.
 */
export function localizeServices(serviceList: Service[], locale: string): Service[] {
	return serviceList.map((s) => localizeService(s, locale));
}

export const services: Service[] = [
	{
		opCodeID: 'SVC-001',
		requiresCombustionEngine: true,
		opCodeDescription: 'Synthetic Oil Change',
		serviceOperationsDescription: 'Full synthetic oil change with filter replacement and multi-point inspection',
		package: 'Basic',
		maintenance: true,
		validation: false,
		price: 110.0,
		laborHours: 0.5,
		discounts: [],
	},
	{
		opCodeID: 'SVC-002',
		opCodeDescription: 'Tire Rotation and Balance',
		serviceOperationsDescription: 'Rotate all four tires and balance for even wear',
		package: 'Basic',
		maintenance: true,
		validation: false,
		price: 40.0,
		laborHours: 0.5,
		discounts: [],
	},
	{
		opCodeID: 'SVC-003',
		opCodeDescription: 'Brake System Inspection',
		serviceOperationsDescription: 'Complete inspection of brake pads, rotors, and fluid levels',
		package: 'Basic',
		maintenance: false,
		validation: true,
		price: 50.0,
		laborHours: 0.5,
		discounts: [],
	},
	{
		opCodeID: 'SVC-004',
		opCodeDescription: 'Multi-Point Vehicle Inspection',
		serviceOperationsDescription: 'Comprehensive 27-point inspection covering all major vehicle systems',
		package: 'Basic, Premium',
		maintenance: true,
		validation: true,
		price: 89.0,
		laborHours: 1.0,
		discounts: [],
	},
	{
		opCodeID: 'SVC-005',
		requiresCombustionEngine: true,
		opCodeDescription: 'Engine Air Filter Replacement',
		serviceOperationsDescription: 'Replace engine air filter with a quality filter',
		package: 'Basic',
		maintenance: true,
		validation: false,
		price: 60.0,
		laborHours: 0.25,
		discounts: [],
	},
	{
		opCodeID: 'SVC-006',
		opCodeDescription: 'Cabin Air Filter Replacement',
		serviceOperationsDescription: 'Replace cabin air filter for improved air quality',
		package: 'Basic',
		maintenance: true,
		validation: false,
		price: 70.0,
		laborHours: 0.25,
		discounts: [],
	},
	{
		opCodeID: 'SVC-007',
		opCodeDescription: 'Battery Test and Health Check',
		serviceOperationsDescription: 'Complete battery diagnostic including load test and terminal inspection',
		package: 'Basic',
		maintenance: false,
		validation: true,
		price: 0.0,
		laborHours: 0.25,
		discounts: [],
	},
	{
		opCodeID: 'SVC-008',
		opCodeDescription: 'Four-Wheel Alignment',
		serviceOperationsDescription: 'Precision four-wheel alignment using computerized equipment',
		package: 'Premium',
		maintenance: true,
		validation: false,
		price: 120.0,
		laborHours: 1.0,
		discounts: [],
	},
];
