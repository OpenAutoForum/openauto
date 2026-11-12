import { normalizeLocale, resolveLocale, type SupportedLocale } from './locale-config.js';

const en = {
	'common.error': 'Something went wrong. Please try again.',
	'common.signIn': 'Please sign in to continue.',
	'common.notFound': 'The requested information is not available.',
	'common.invalidInput': 'Please check the information provided and try again.',
	'dealer.title': 'Find Dealers',
	'dealer.description':
		'Find service dealers using this tool, not web search or training data. Accepts city/state, coordinates or a known postal code as a search origin; unknown postal codes retain exact filtering. Results are sorted by distance when an origin resolves. Supported cities: {cities}. If no dealer is nearby, the nearest options may be returned; check the distances before calling them nearby.',
	'dealer.invoking': 'Searching for dealers...',
	'dealer.invoked': 'Found dealers',
	'dealer.empty': 'Found no dealers matching this search.',
	'dealer.found': 'Found {count} dealer(s) near you.',
	'dealer.foundWithoutOrigin': 'Found {count} dealer(s) matching this search.',
	'dealer.nearest': 'Found {count} dealer(s) — nearest is {distance} away.',
	'dealer.error': 'Unable to search for dealers. Please try again.',
	'capabilities.title': 'Get System Capabilities',
	'capabilities.description':
		'Returns readable and writable capabilities supported by this assistant and the tools for each resource. Use this when the customer asks what you can do, which actions are supported, or requests an unsupported action. Output: readable and writable resource groups with descriptions and tool names; summary with canRead, canWrite and cannotModify lists.',
	'capabilities.invoking': 'Loading capabilities...',
	'capabilities.invoked': 'Capabilities loaded',
	'capabilities.loaded': 'Capabilities loaded.',
	'capabilities.vehicle_catalog':
		'Vehicle models, trim configurations, and feature-by-feature comparisons across makes',
	'capabilities.simulatedInventory': 'Simulated inventory and prices for the {brand} demo',
	'capabilities.read.simulatedInventory': 'simulated {brand} inventory',
	'capabilities.inventory': 'Live dealer stock with pricing, availability, and location filtering',
	'capabilities.dealers': 'Authorized dealer locations, addresses, and contact details',
	'capabilities.services': 'Available service operations for a vehicle at a dealer',
	'capabilities.customer': 'Customer profile, registered vehicles, and existing appointments',
	'capabilities.customerWithoutScheduler': 'Customer profile and registered vehicles',
	'capabilities.customerProfile': 'Customer profile',
	'customer.profileDescription':
		'Fetches the authenticated customer profile: customerKey, name, contactMethods, address and optional preferredDealerId.',
	'capabilities.scheduling': 'Available appointment time slots at a dealer',
	'capabilities.appointments': 'Book, reschedule, or cancel service appointments via guided wizard',
	'capabilities.read.vehicle_catalog': 'vehicle catalog (models, trims, comparisons)',
	'capabilities.read.inventory': 'live dealer inventory',
	'capabilities.read.dealers': 'dealer locations',
	'capabilities.read.services': 'service options',
	'capabilities.read.customer': 'customer profile, vehicles, and appointments',
	'capabilities.read.customerWithoutScheduler': 'customer profile and vehicles',
	'capabilities.read.customerProfile': 'customer profile',
	'capabilities.read.scheduling': 'available appointment time slots',
	'capabilities.write.appointments': 'service appointments (book, reschedule, cancel)',
	'capabilities.restricted.customer': 'customer profile',
	'capabilities.restricted.vehicles': 'vehicle records',
	'capabilities.restricted.dealers': 'dealer data',
	'capabilities.restricted.pricing': 'pricing',
	'widget.vehicle-list':
		"Displays the customer's vehicles with year, make, model, color, mileage, and VIN. Do not list or repeat these details.",
	'widget.dealer-list':
		'Displays dealer cards with name, address, distance and contact info. Do not list or repeat these details.',
	'widget.service-list':
		'Displays available services with name, description, category, price estimate, and labor time. Do not list or summarize services.',
	'widget.booking-wizard':
		'An interactive booking wizard that guides through vehicle selection, dealer selection, service selection, time slot selection, transportation selection, and final booking. The wizard handles all selections through its UI — do NOT ask for selections in chat.',
	'widget.cancellation-wizard':
		'An interactive cancellation wizard for permanently cancelling appointments. Shows appointment details for review before confirming. Cancellation is permanent and cannot be undone. Do not ask for selections in chat.',
	'widget.update-wizard':
		'An interactive update wizard for modifying appointment details (date/time, services, transportation, comments). Shows a side-by-side comparison before confirming changes. Do NOT ask for selections in chat.',
	'oauth.title': 'Sign In - Open Auto',
	'oauth.signIn': 'Sign In',
	'oauth.subtitle': 'Sign in to manage your vehicle services',
	'oauth.email': 'Email',
	'oauth.emailPlaceholder': 'Enter your email',
	'oauth.password': 'Password',
	'oauth.passwordPlaceholder': 'Enter any password',
	'oauth.demoAccounts': 'Demo Accounts',
	'oauth.demoEmails': 'Use any of these emails:',
	'oauth.demoPassword': 'Any password will work.',
	'oauth.invalid_user': 'Email not found. Please use one of the demo accounts below.',
	'oauth.invalid_client': 'Invalid client. Please try again.',
	'oauth.invalid_redirect_uri': 'Invalid redirect URI for this client.',
	'oauth.invalidCode': 'Invalid authorization code',
	'oauth.expiredCode': 'Authorization code expired',
	'oauth.clientMismatch': 'Client mismatch',
	'oauth.invalidVerifier': 'Invalid code verifier',
} as const;

export type BackendMessageKey = keyof typeof en;
type Messages = Record<BackendMessageKey, string>;

const pt: Messages = {
	'common.error': 'Ocorreu um erro. Tente novamente.',
	'common.signIn': 'Entre na sua conta para continuar.',
	'common.notFound': 'As informações solicitadas não estão disponíveis.',
	'common.invalidInput': 'Confira os dados informados e tente novamente.',
	'dealer.title': 'Buscar concessionárias',
	'dealer.description':
		'Busque concessionárias para serviços com esta ferramenta, não com buscas na web ou dados de treinamento. Aceita cidade/estado, coordenadas ou CEP conhecido como origem; CEPs desconhecidos mantêm o filtro exato. Os resultados são ordenados por distância quando há origem resolvida. Cidades atendidas: {cities}. Se não houver concessionária próxima, podem ser retornadas as opções mais próximas; confira as distâncias antes de afirmar que estão perto.',
	'dealer.invoking': 'Buscando concessionárias...',
	'dealer.invoked': 'Concessionárias encontradas',
	'dealer.empty': 'Nenhuma concessionária encontrada para esta busca.',
	'dealer.found': '{count} concessionária(s) encontrada(s) perto de você.',
	'dealer.foundWithoutOrigin': '{count} concessionária(s) encontrada(s) para esta busca.',
	'dealer.nearest': '{count} concessionária(s) encontrada(s) — a mais próxima está a {distance}.',
	'dealer.error': 'Não foi possível buscar concessionárias. Tente novamente.',
	'capabilities.title': 'Consultar funcionalidades do sistema',
	'capabilities.description':
		'Retorna as funcionalidades de consulta e alteração disponíveis neste assistente e as ferramentas de cada recurso. Use quando o cliente perguntar o que você pode fazer, quais ações são permitidas ou solicitar uma ação não disponível. Saída: grupos readable e writable com recursos, descrições e nomes de ferramentas; summary com listas canRead, canWrite e cannotModify.',
	'capabilities.invoking': 'Carregando funcionalidades...',
	'capabilities.invoked': 'Funcionalidades carregadas',
	'capabilities.loaded': 'Funcionalidades carregadas.',
	'capabilities.vehicle_catalog':
		'Modelos de veículos, configurações de versões e comparações de características entre marcas',
	'capabilities.simulatedInventory': 'Estoque e preços simulados para a demo {brand}',
	'capabilities.read.simulatedInventory': 'estoque simulado {brand}',
	'capabilities.inventory': 'Estoque atual das concessionárias com preços, disponibilidade e filtro por localização',
	'capabilities.dealers': 'Localizações, endereços e contatos de concessionárias autorizadas',
	'capabilities.services': 'Serviços disponíveis para um veículo em uma concessionária',
	'capabilities.customer': 'Perfil do cliente, veículos cadastrados e agendamentos existentes',
	'capabilities.customerWithoutScheduler': 'Perfil do cliente e veículos cadastrados',
	'capabilities.customerProfile': 'Perfil do cliente',
	'customer.profileDescription':
		'Consulta o perfil autenticado do cliente: customerKey, name, contactMethods, address e preferredDealerId opcional.',
	'capabilities.scheduling': 'Horários disponíveis para agendamento em uma concessionária',
	'capabilities.appointments': 'Agendar, reagendar ou cancelar serviços por meio de um assistente guiado',
	'capabilities.read.vehicle_catalog': 'catálogo de veículos (modelos, versões, comparações)',
	'capabilities.read.inventory': 'estoque atual das concessionárias',
	'capabilities.read.dealers': 'localizações das concessionárias',
	'capabilities.read.services': 'opções de serviços',
	'capabilities.read.customer': 'perfil do cliente, veículos e agendamentos',
	'capabilities.read.customerWithoutScheduler': 'perfil do cliente e veículos',
	'capabilities.read.customerProfile': 'perfil do cliente',
	'capabilities.read.scheduling': 'horários disponíveis para agendamento',
	'capabilities.write.appointments': 'agendamentos de serviços (agendar, reagendar, cancelar)',
	'capabilities.restricted.customer': 'perfil do cliente',
	'capabilities.restricted.vehicles': 'registros dos veículos',
	'capabilities.restricted.dealers': 'dados das concessionárias',
	'capabilities.restricted.pricing': 'preços',
	'widget.vehicle-list':
		'Exibe os veículos do cliente com ano, marca, modelo, cor, quilometragem e VIN. Não liste nem repita esses dados.',
	'widget.dealer-list':
		'Exibe cartões de concessionárias com nome, endereço, distância e informações de contato. Não liste nem repita esses dados.',
	'widget.service-list':
		'Exibe os serviços disponíveis com nome, descrição, categoria, estimativa de preço e tempo de mão de obra. Não liste nem resuma os serviços.',
	'widget.booking-wizard':
		'Assistente interativo de agendamento que orienta a seleção do veículo, concessionária, serviços, horário e transporte até a confirmação final. Todas as escolhas são feitas na interface — NÃO solicite escolhas no chat.',
	'widget.cancellation-wizard':
		'Assistente interativo para cancelar agendamentos permanentemente. Exibe os detalhes do agendamento para revisão antes da confirmação. O cancelamento é permanente e não pode ser desfeito. Não solicite escolhas no chat.',
	'widget.update-wizard':
		'Assistente interativo para alterar detalhes do agendamento (data e horário, serviços, transporte e comentários). Exibe uma comparação lado a lado antes de confirmar as alterações. NÃO solicite escolhas no chat.',
	'oauth.title': 'Entrar - Open Auto',
	'oauth.signIn': 'Entrar',
	'oauth.subtitle': 'Entre para gerenciar os serviços do seu veículo',
	'oauth.email': 'E-mail',
	'oauth.emailPlaceholder': 'Digite seu e-mail',
	'oauth.password': 'Senha',
	'oauth.passwordPlaceholder': 'Digite qualquer senha',
	'oauth.demoAccounts': 'Contas de demonstração',
	'oauth.demoEmails': 'Use qualquer um destes e-mails:',
	'oauth.demoPassword': 'Qualquer senha funciona.',
	'oauth.invalid_user': 'E-mail não encontrado. Use uma das contas de demonstração abaixo.',
	'oauth.invalid_client': 'Cliente inválido. Tente novamente.',
	'oauth.invalid_redirect_uri': 'URI de redirecionamento inválida para este cliente.',
	'oauth.invalidCode': 'Código de autorização inválido',
	'oauth.expiredCode': 'Código de autorização expirado',
	'oauth.clientMismatch': 'Cliente não corresponde',
	'oauth.invalidVerifier': 'Verificador de código inválido',
};

const es: Messages = {
	'common.error': 'Ocurrió un error. Inténtalo de nuevo.',
	'common.signIn': 'Inicia sesión para continuar.',
	'common.notFound': 'La información solicitada no está disponible.',
	'common.invalidInput': 'Revisa los datos proporcionados e inténtalo de nuevo.',
	'dealer.title': 'Buscar distribuidores',
	'dealer.description':
		'Busca distribuidores de servicio con esta herramienta, no con búsquedas web ni datos de entrenamiento. Acepta ciudad/estado, coordenadas o un código postal conocido como origen; los códigos desconocidos mantienen el filtro exacto. Los resultados se ordenan por distancia cuando se resuelve el origen. Ciudades disponibles: {cities}. Si no hay distribuidores cerca, se pueden devolver las opciones más cercanas; revisa las distancias antes de decir que están cerca.',
	'dealer.invoking': 'Buscando distribuidores...',
	'dealer.invoked': 'Distribuidores encontrados',
	'dealer.empty': 'No se encontraron distribuidores para esta búsqueda.',
	'dealer.found': 'Se encontraron {count} distribuidor(es) cerca de ti.',
	'dealer.foundWithoutOrigin': 'Se encontraron {count} distribuidor(es) para esta búsqueda.',
	'dealer.nearest': 'Se encontraron {count} distribuidor(es) — el más cercano está a {distance}.',
	'dealer.error': 'No fue posible buscar distribuidores. Inténtalo de nuevo.',
	'capabilities.title': 'Consultar funcionalidades del sistema',
	'capabilities.description':
		'Devuelve las funcionalidades de consulta y modificación disponibles en este asistente y las herramientas de cada recurso. Úsala cuando el cliente pregunte qué puedes hacer, qué acciones se permiten o solicite una acción no disponible. Salida: grupos readable y writable con recursos, descripciones y nombres de herramientas; summary con listas canRead, canWrite y cannotModify.',
	'capabilities.invoking': 'Cargando funcionalidades...',
	'capabilities.invoked': 'Funcionalidades cargadas',
	'capabilities.loaded': 'Funcionalidades cargadas.',
	'capabilities.vehicle_catalog':
		'Modelos de vehículos, configuraciones de versiones y comparaciones de características entre marcas',
	'capabilities.simulatedInventory': 'Inventario y precios simulados para la demo {brand}',
	'capabilities.read.simulatedInventory': 'inventario simulado {brand}',
	'capabilities.inventory':
		'Inventario actual de los distribuidores con precios, disponibilidad y filtro por ubicación',
	'capabilities.dealers': 'Ubicaciones, direcciones y contactos de distribuidores autorizados',
	'capabilities.services': 'Servicios disponibles para un vehículo en un distribuidor',
	'capabilities.customer': 'Perfil del cliente, vehículos registrados y citas existentes',
	'capabilities.customerWithoutScheduler': 'Perfil del cliente y vehículos registrados',
	'capabilities.customerProfile': 'Perfil del cliente',
	'customer.profileDescription':
		'Consulta el perfil autenticado del cliente: customerKey, name, contactMethods, address y preferredDealerId opcional.',
	'capabilities.scheduling': 'Horarios disponibles para citas en un distribuidor',
	'capabilities.appointments': 'Reservar, reprogramar o cancelar citas de servicio mediante un asistente guiado',
	'capabilities.read.vehicle_catalog': 'catálogo de vehículos (modelos, versiones, comparaciones)',
	'capabilities.read.inventory': 'inventario actual de los distribuidores',
	'capabilities.read.dealers': 'ubicaciones de los distribuidores',
	'capabilities.read.services': 'opciones de servicios',
	'capabilities.read.customer': 'perfil del cliente, vehículos y citas',
	'capabilities.read.customerWithoutScheduler': 'perfil del cliente y vehículos',
	'capabilities.read.customerProfile': 'perfil del cliente',
	'capabilities.read.scheduling': 'horarios disponibles para citas',
	'capabilities.write.appointments': 'citas de servicio (reservar, reprogramar, cancelar)',
	'capabilities.restricted.customer': 'perfil del cliente',
	'capabilities.restricted.vehicles': 'registros de vehículos',
	'capabilities.restricted.dealers': 'datos de distribuidores',
	'capabilities.restricted.pricing': 'precios',
	'widget.vehicle-list':
		'Muestra los vehículos del cliente con año, marca, modelo, color, kilometraje y VIN. No enumeres ni repitas estos datos.',
	'widget.dealer-list':
		'Muestra tarjetas de distribuidores con nombre, dirección, distancia e información de contacto. No enumeres ni repitas estos datos.',
	'widget.service-list':
		'Muestra los servicios disponibles con nombre, descripción, categoría, precio estimado y tiempo de mano de obra. No enumeres ni resumas los servicios.',
	'widget.booking-wizard':
		'Asistente interactivo de reserva que guía la selección del vehículo, distribuidor, servicios, horario y transporte hasta la confirmación final. Todas las selecciones se realizan en la interfaz — NO solicites selecciones en el chat.',
	'widget.cancellation-wizard':
		'Asistente interactivo para cancelar citas permanentemente. Muestra los detalles de la cita para revisión antes de confirmar. La cancelación es permanente y no se puede deshacer. No solicites selecciones en el chat.',
	'widget.update-wizard':
		'Asistente interactivo para modificar detalles de la cita (fecha y hora, servicios, transporte y comentarios). Muestra una comparación lado a lado antes de confirmar los cambios. NO solicites selecciones en el chat.',
	'oauth.title': 'Iniciar sesión - Open Auto',
	'oauth.signIn': 'Iniciar sesión',
	'oauth.subtitle': 'Inicia sesión para gestionar los servicios de tu vehículo',
	'oauth.email': 'Correo electrónico',
	'oauth.emailPlaceholder': 'Ingresa tu correo electrónico',
	'oauth.password': 'Contraseña',
	'oauth.passwordPlaceholder': 'Ingresa cualquier contraseña',
	'oauth.demoAccounts': 'Cuentas de demostración',
	'oauth.demoEmails': 'Usa cualquiera de estos correos:',
	'oauth.demoPassword': 'Cualquier contraseña funciona.',
	'oauth.invalid_user': 'Correo no encontrado. Usa una de las cuentas de demostración de abajo.',
	'oauth.invalid_client': 'Cliente inválido. Inténtalo de nuevo.',
	'oauth.invalid_redirect_uri': 'URI de redirección inválida para este cliente.',
	'oauth.invalidCode': 'Código de autorización inválido',
	'oauth.expiredCode': 'Código de autorización expirado',
	'oauth.clientMismatch': 'El cliente no coincide',
	'oauth.invalidVerifier': 'Verificador de código inválido',
};

export const backendMessages: Record<SupportedLocale, Messages> = {
	'en-US': en,
	'es-MX': es,
	'pt-BR': pt,
};

/** Application-owned plain text only; HTML callers must escape the resulting text. */
export function backendMessage(
	key: BackendMessageKey,
	locale: string = resolveLocale(),
	values: Record<string, string | number> = {},
): string {
	const template = backendMessages[normalizeLocale(locale) ?? 'en-US'][key];
	return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
		Object.hasOwn(values, name) ? String(values[name]) : placeholder,
	);
}
