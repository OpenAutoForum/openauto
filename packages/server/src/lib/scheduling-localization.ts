import type { Appointment } from '@openautoforum/standards/scheduling';
import { requireProvider } from '../pack/active-pack.js';
import { backendMessage } from './backend-i18n.js';
import { createAuthChallengeResponse } from './errors.js';
import { normalizeLocale, resolveLocale } from './locale-config.js';

// Application-owned scheduler copy. Identifiers, user comments and provider data are never translated.
const messages = {
	accountMissing: [
		'No account found. Please contact your dealership.',
		'Nenhuma conta encontrada. Entre em contato com sua concessionária.',
		'No se encontró una cuenta. Contacta a tu distribuidor.',
	],
	noVehicles: [
		'No vehicles are registered to your account. Please register a vehicle through your dealership or account portal to book service.',
		'Nenhum veículo cadastrado na sua conta. Cadastre um veículo pela concessionária ou pelo portal da conta para agendar um serviço.',
		'No hay vehículos registrados en tu cuenta. Registra un vehículo mediante tu distribuidor o el portal de tu cuenta para agendar un servicio.',
	],
	contextMissing: [
		'Scheduling context not found.',
		'Contexto de agendamento não encontrado.',
		'No se encontró el contexto de la cita.',
	],
	bookingContextMissing: [
		'Booking context not found.',
		'Contexto de reserva não encontrado.',
		'No se encontró el contexto de la reserva.',
	],
	appointmentMissing: ['Appointment not found.', 'Agendamento não encontrado.', 'No se encontró la cita.'],
	appointmentInactive: [
		'Appointment not found or no longer active: {id}',
		'Agendamento não encontrado ou não está mais ativo: {id}',
		'Cita no encontrada o ya no está activa: {id}',
	],
	cancelFailed: [
		'Appointment could not be cancelled.',
		'Não foi possível cancelar o agendamento.',
		'No se pudo cancelar la cita.',
	],
	provideId: ['Provide appointmentId or vin', 'Informe appointmentId ou vin', 'Proporciona appointmentId o vin'],
	vehicleMissing: ['Vehicle not found: {id}', 'Veículo não encontrado: {id}', 'Vehículo no encontrado: {id}'],
	bookingReady: [
		'Booking wizard ready. You have {count} vehicle(s) available.',
		'Assistente de agendamento pronto. Você tem {count} veículo(s) disponível(is).',
		'Asistente de reserva listo. Tienes {count} vehículo(s) disponible(s).',
	],
	updateReady: ['Update wizard ready.', 'Assistente de alteração pronto.', 'Asistente de actualización listo.'],
	cancellationReady: [
		'The cancellation wizard is ready. Please make your selections above.',
		'O assistente de cancelamento está pronto. Faça suas seleções acima.',
		'El asistente de cancelación está listo. Haz tus selecciones arriba.',
	],
	booked: [
		'Appointment booked. Confirmation: {confirmation}',
		'Agendamento realizado. Confirmação: {confirmation}',
		'Cita reservada. Confirmación: {confirmation}',
	],
	updated: [
		'Appointment {id} updated successfully.',
		'Agendamento {id} alterado com sucesso.',
		'Cita {id} actualizada correctamente.',
	],
	cancelled: ['Appointment {id} has been cancelled.', 'Agendamento {id} cancelado.', 'La cita {id} fue cancelada.'],
	slotsLoaded: ['Time slots loaded', 'Horários carregados', 'Horarios cargados'],
	appointmentsLoaded: [
		'You have {count} upcoming appointment(s).',
		'Você tem {count} agendamento(s) próximo(s).',
		'Tienes {count} cita(s) próxima(s).',
	],
	profileLoaded: ['Profile loaded for {name}.', 'Perfil de {name} carregado.', 'Perfil de {name} cargado.'],
	vehiclesLoaded: [
		'You have {count} vehicle(s) on file.',
		'Você tem {count} veículo(s) cadastrado(s).',
		'Tienes {count} vehículo(s) registrado(s).',
	],
	vehicleLoaded: ['{vehicle} loaded.', '{vehicle} carregado.', '{vehicle} cargado.'],
	intervalsLoaded: [
		'Found {count} service interval(s) near {mileage} {unit}. Recommendations are simulated.',
		'{count} intervalo(s) de serviço encontrado(s) próximo(s) de {mileage} {unit}. As recomendações são simuladas.',
		'Se encontraron {count} intervalo(s) de servicio cerca de {mileage} {unit}. Las recomendaciones son simuladas.',
	],
	servicesLoaded: [
		'{count} service(s) available at this dealer.',
		'{count} serviço(s) disponível(is) nesta concessionária.',
		'{count} servicio(s) disponible(s) en este distribuidor.',
	],
	optionsLoaded: [
		'{advisors} advisor(s) and {transports} transport option(s) available.',
		'{advisors} consultor(es) e {transports} opção(ões) de transporte disponível(is).',
		'{advisors} asesor(es) y {transports} opción(es) de transporte disponible(s).',
	],
} as const;

export function schedulingMessage(
	key: keyof typeof messages,
	locale: string = resolveLocale(),
	values: Record<string, string | number> = {},
): string {
	const index = normalizeLocale(locale) === 'pt-BR' ? 1 : normalizeLocale(locale) === 'es-MX' ? 2 : 0;
	return messages[key][index].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
		Object.hasOwn(values, name) ? String(values[name]) : placeholder,
	);
}

const instructions = {
	'which vehicle do you want to use': ['qual veículo você quer usar', 'qué vehículo quieres usar'],
	'which dealer would you prefer': ['qual concessionária você prefere', 'qué distribuidor prefieres'],
	'what services do you need': ['quais serviços você precisa', 'qué servicios necesitas'],
	'what time works for you': ['qual horário funciona para você', 'qué horario te conviene'],
	'how will you get around during service': [
		'como você vai se deslocar durante o serviço',
		'cómo te trasladarás durante el servicio',
	],
	'help questions from the wizard Help panel (marked with [BOOKING WIZARD HELP REQUEST])': [
		'perguntas de ajuda do painel do assistente (marcadas [BOOKING WIZARD HELP REQUEST])',
		'preguntas de Ayuda del asistente (marcadas [BOOKING WIZARD HELP REQUEST])',
	],
	'explicit requests to cancel the booking process': [
		'pedidos explícitos para encerrar o processo de agendamento',
		'solicitudes explícitas para detener el proceso de reserva',
	],
	'general questions not related to making selections': [
		'perguntas gerais não relacionadas a seleções',
		'preguntas generales no relacionadas con selecciones',
	],
	'answering questions about the booked appointment': [
		'responder perguntas sobre o agendamento realizado',
		'responder preguntas sobre la cita reservada',
	],
	'cancelling or rescheduling if the user asks': [
		'cancelar ou reagendar se o usuário pedir',
		'cancelar o reprogramar si el usuario lo pide',
	],
	'booking another appointment unless the user asks': [
		'agendar outro serviço sem pedido do usuário',
		'reservar otra cita sin solicitud del usuario',
	],
	'which appointment do you want to update': ['qual agendamento você quer alterar', 'qué cita quieres actualizar'],
	'what date or time do you prefer': ['qual data ou horário você prefere', 'qué fecha u horario prefieres'],
	'which services do you want to change': ['quais serviços você quer alterar', 'qué servicios quieres cambiar'],
	'help questions from the wizard': ['perguntas de ajuda do assistente', 'preguntas de Ayuda del asistente'],
	'explicit requests to cancel the update process': [
		'pedidos explícitos para encerrar o processo de alteração',
		'solicitudes explícitas para detener la actualización',
	],
	'which dealer should I use': ['qual concessionária devo usar', 'qué distribuidor debo usar'],
	'which appointment should I cancel': ['qual agendamento devo cancelar', 'qué cita debo cancelar'],
	'are you sure you want to cancel': ['tem certeza de que quer cancelar', 'seguro que quieres cancelar'],
	'help questions from the cancellation wizard': [
		'perguntas de ajuda do assistente de cancelamento',
		'preguntas de Ayuda del asistente de cancelación',
	],
	'explicit requests to stop the cancellation flow': [
		'pedidos explícitos para encerrar o fluxo de cancelamento',
		'solicitudes explícitas para detener la cancelación',
	],
	'booking a new appointment if the user wants to reschedule': [
		'agendar um novo serviço se o usuário quiser reagendar',
		'reservar una nueva cita si el usuario quiere reprogramar',
	],
	'scheduling appointments': ['agendar serviços', 'agendar citas'],
	'explaining services': ['explicar serviços', 'explicar servicios'],
	'browsing inventory': ['consultar o estoque', 'consultar el inventario'],
	'finding dealers': ['encontrar concessionárias', 'encontrar concesionarios'],
	'scheduling service appointments': ['agendar serviços', 'agendar citas de servicio'],
	'viewing vehicle information': ['consultar informações do veículo', 'consultar información del vehículo'],
	'adding vehicles': ['adicionar veículos', 'agregar vehículos'],
	'removing vehicles': ['remover veículos', 'eliminar vehículos'],
	'modifying vehicle fields': ['alterar dados dos veículos', 'modificar datos de vehículos'],
	'explaining services for this vehicle': [
		'explicar serviços para este veículo',
		'explicar servicios para este vehículo',
	],
	'scheduling a service appointment': ['agendar um serviço', 'agendar una cita de servicio'],
} as const;

export function schedulingInstruction(key: keyof typeof instructions, locale: string): string {
	return normalizeLocale(locale) === 'pt-BR'
		? instructions[key][0]
		: normalizeLocale(locale) === 'es-MX'
			? instructions[key][1]
			: key;
}

const toolCopy = {
	start_booking: [
		[
			'Start Booking Wizard',
			'If the conversation explicitly identifies a vehicle, including an accepted offer to schedule it, pass its known VIN or modelName and any known make/year in vehicleContext. Never invent identifiers, choose a primary vehicle, or ask follow-ups to fill context. A unique owned match skips vehicle selection; otherwise the wizard asks. ' +
				'Call immediately with conversationLocale inferred from the user message when the user wants to book service; do not ask follow-up questions. The authenticated account supplies vehicles, address and preferred dealer. If authentication is required, ask the user to sign in and retry; never collect vehicle or location manually. The interactive wizard handles vehicle, dealer (explicit selection), services, time, transportation and final review. Do not ask for or make selections in chat. Only answer Help panel questions marked [BOOKING WIZARD HELP REQUEST], without selecting for the user. Completion is marked [BOOKING COMPLETE].',
			'Starting booking wizard...',
			'Booking wizard ready',
		],
		[
			'Iniciar assistente de agendamento',
			'Se a conversa identifica explicitamente um veículo, inclusive ao aceitar uma oferta de agendamento, passe o VIN ou modelName conhecido e make/year conhecidos em vehicleContext. Nunca invente identificadores, escolha o veículo principal ou faça perguntas para completar o contexto. Uma correspondência única da conta pula a seleção de veículo; caso contrário, o assistente pergunta. ' +
				'Chame imediatamente com conversationLocale inferido da mensagem do usuário quando o usuário quiser agendar serviço; não faça perguntas adicionais. A conta autenticada fornece veículos, endereço e concessionária preferida. Se autenticação for necessária, peça para entrar e tentar novamente; nunca colete veículo ou localização manualmente. O assistente interativo controla veículo, concessionária (seleção explícita), serviços, horário, transporte e revisão final. Não peça nem faça seleções no chat. Responda apenas às perguntas do painel de ajuda marcadas [BOOKING WIZARD HELP REQUEST], sem selecionar pelo usuário. A conclusão é marcada [BOOKING COMPLETE].',
			'Iniciando assistente de agendamento...',
			'Assistente de agendamento pronto',
		],
		[
			'Iniciar asistente de reserva',
			'Si la conversación identifica explícitamente un vehículo, incluso al aceptar una oferta de reserva, pasa su VIN o modelName conocido y make/year conocidos en vehicleContext. Nunca inventes identificadores, elijas el vehículo principal ni hagas preguntas para completar el contexto. Una coincidencia única de la cuenta omite la selección de vehículo; de lo contrario, el asistente pregunta. ' +
				'Llama inmediatamente con conversationLocale inferido del mensaje del usuario cuando el usuario quiera agendar servicio; no hagas preguntas adicionales. La cuenta autenticada proporciona vehículos, dirección y distribuidor preferido. Si se requiere autenticación, pide iniciar sesión y reintentar; nunca recopiles vehículo o ubicación manualmente. El asistente controla vehículo, distribuidor (selección explícita), servicios, horario, transporte y revisión final. No pidas ni hagas selecciones en el chat. Responde solo preguntas de Ayuda marcadas [BOOKING WIZARD HELP REQUEST], sin seleccionar por el usuario. La finalización se marca [BOOKING COMPLETE].',
			'Iniciando asistente de reserva...',
			'Asistente de reserva listo',
		],
	],
	book_appointment: [
		[
			'Book Appointment',
			'Books a service appointment. Called only by the booking wizard widget, not directly by the model.',
			'Booking appointment...',
			'Appointment booked',
		],
		[
			'Agendar serviço',
			'Agenda um serviço. Chamada apenas pelo widget de agendamento, não diretamente pelo modelo.',
			'Agendando serviço...',
			'Serviço agendado',
		],
		[
			'Reservar cita',
			'Reserva una cita de servicio. Solo el widget de reserva debe llamarla, no directamente el modelo.',
			'Reservando cita...',
			'Cita reservada',
		],
	],
	start_update: [
		[
			'Start Update Wizard',
			'Call immediately without follow-up questions when the user wants to modify or reschedule an existing service appointment. The wizard handles dealer, appointment, editable details (date/time, services, transportation, comments), before/after review and confirmation. Do not ask for or make selections in chat. Only answer wizard Help panel questions. Completion is marked [UPDATE COMPLETE].',
			'Starting update wizard...',
			'Update wizard ready',
		],
		[
			'Iniciar assistente de alteração',
			'Chame imediatamente sem perguntas adicionais para alterar ou reagendar um serviço existente. O assistente controla concessionária, agendamento, detalhes editáveis (data/horário, serviços, transporte, comentários), comparação antes/depois e confirmação. Não peça nem faça seleções no chat. Responda apenas às perguntas do painel de ajuda. A conclusão é marcada [UPDATE COMPLETE].',
			'Iniciando assistente de alteração...',
			'Assistente de alteração pronto',
		],
		[
			'Iniciar asistente de actualización',
			'Llama inmediatamente sin preguntas adicionales para modificar o reprogramar una cita existente. El asistente controla distribuidor, cita, detalles editables (fecha/hora, servicios, transporte, comentarios), comparación antes/después y confirmación. No pidas ni hagas selecciones en el chat. Responde solo preguntas del panel de Ayuda. La finalización se marca [UPDATE COMPLETE].',
			'Iniciando asistente de actualización...',
			'Asistente de actualización listo',
		],
	],
	update_appointment: [
		[
			'Update Appointment',
			'Updates a service appointment. Called only by the update wizard widget, not directly by the model.',
			'Updating appointment...',
			'Appointment updated',
		],
		[
			'Alterar agendamento',
			'Altera um agendamento. Chamada apenas pelo widget de alteração, não diretamente pelo modelo.',
			'Alterando agendamento...',
			'Agendamento alterado',
		],
		[
			'Actualizar cita',
			'Actualiza una cita. Solo el widget de actualización debe llamarla, no directamente el modelo.',
			'Actualizando cita...',
			'Cita actualizada',
		],
	],
	start_cancellation: [
		[
			'Start Cancellation Wizard',
			'Launches the cancellation wizard. It controls dealer and appointment selection, review and final confirmation. Do not ask for selections in chat. Cancellation is permanent and cannot be undone. Requires scheduling authentication.',
			'Starting cancellation wizard...',
			'Cancellation wizard ready',
		],
		[
			'Iniciar assistente de cancelamento',
			'Abre o assistente de cancelamento. Ele controla seleção de concessionária e agendamento, revisão e confirmação final. Não peça seleções no chat. O cancelamento é permanente e não pode ser desfeito. Requer autenticação de agendamento.',
			'Iniciando assistente de cancelamento...',
			'Assistente de cancelamento pronto',
		],
		[
			'Iniciar asistente de cancelación',
			'Abre el asistente de cancelación. Controla distribuidor, cita, revisión y confirmación final. No pidas selecciones en el chat. La cancelación es permanente y no puede deshacerse. Requiere autenticación de citas.',
			'Iniciando asistente de cancelación...',
			'Asistente de cancelación listo',
		],
	],
	cancel_appointment: [
		[
			'Cancel Appointment',
			'Permanently cancels an appointment after user confirmation in the cancellation wizard. Cannot be undone. App-only; must be called by the widget.',
			'Cancelling appointment...',
			'Appointment cancelled',
		],
		[
			'Cancelar agendamento',
			'Cancela permanentemente após confirmação do usuário no assistente. Não pode ser desfeito. Apenas para o aplicativo; deve ser chamada pelo widget.',
			'Cancelando agendamento...',
			'Agendamento cancelado',
		],
		[
			'Cancelar cita',
			'Cancela permanentemente tras confirmación del usuario en el asistente. No puede deshacerse. Solo para la aplicación; debe llamarla el widget.',
			'Cancelando cita...',
			'Cita cancelada',
		],
	],
	get_available_time_slots: [
		[
			'Get Available Time Slots',
			'Returns available service appointment slots for dealerId over startDate/endDate. Uses the dealer service hours and timezone, excludes Sundays and marks unavailable slots deterministically. Requires scheduling authentication.',
			'Checking availability...',
			'Time slots loaded',
		],
		[
			'Consultar horários disponíveis',
			'Retorna horários de serviço para dealerId entre startDate/endDate. Usa horários e fuso da concessionária, exclui domingos e marca indisponibilidade de forma determinística. Requer autenticação de agendamento.',
			'Consultando disponibilidade...',
			'Horários carregados',
		],
		[
			'Consultar horarios disponibles',
			'Devuelve horarios de servicio para dealerId entre startDate/endDate. Usa horarios y zona del distribuidor, excluye domingos y marca indisponibilidad de forma determinista. Requiere autenticación de citas.',
			'Consultando disponibilidad...',
			'Horarios cargados',
		],
	],
	get_appointments: [
		[
			'Get Appointments',
			'Retrieves appointments by appointmentId + dealerId, or vin + dealerId with optional startDate/endDate. dealerId is required in both modes. Cancelled appointments are excluded. Requires scheduling authentication.',
			'Loading appointments...',
			'Appointments loaded',
		],
		[
			'Consultar agendamentos',
			'Consulta por appointmentId + dealerId, ou vin + dealerId com startDate/endDate opcionais. dealerId é obrigatório nos dois modos. Agendamentos cancelados são excluídos. Requer autenticação de agendamento.',
			'Carregando agendamentos...',
			'Agendamentos carregados',
		],
		[
			'Consultar citas',
			'Consulta por appointmentId + dealerId, o vin + dealerId con startDate/endDate opcionales. dealerId es obligatorio en ambos modos. Se excluyen citas canceladas. Requiere autenticación de citas.',
			'Cargando citas...',
			'Citas cargadas',
		],
	],
	get_customer_profile: [
		[
			'Get Customer Profile',
			'Fetches the authenticated customer profile for service workflows: customerKey, name, contactMethods, address and optional preferredDealerId.',
			'Loading profile...',
			'Profile loaded',
		],
		[
			'Consultar perfil do cliente',
			'Consulta o perfil autenticado para serviços: customerKey, name, contactMethods, address e preferredDealerId opcional.',
			'Carregando perfil...',
			'Perfil carregado',
		],
		[
			'Consultar perfil del cliente',
			'Consulta el perfil autenticado para servicios: customerKey, name, contactMethods, address y preferredDealerId opcional.',
			'Cargando perfil...',
			'Perfil cargado',
		],
	],
	get_customer_vehicles: [
		[
			'List Customer Vehicles',
			'Displays authenticated customer registered vehicles in a widget. Returns vehicles (vehicleKey, vin, make, model, modelYear, trim, color, isPrimary, odometer) and count. Use to show vehicles or start service workflows.',
			'Loading vehicles...',
			'Vehicles loaded',
		],
		[
			'Listar veículos do cliente',
			'Exibe veículos cadastrados do cliente autenticado em um widget. Retorna vehicles (vehicleKey, vin, make, model, modelYear, trim, color, isPrimary, odometer) e count. Use para exibir veículos ou iniciar serviços.',
			'Carregando veículos...',
			'Veículos carregados',
		],
		[
			'Listar vehículos del cliente',
			'Muestra vehículos registrados del cliente autenticado en un widget. Devuelve vehicles (vehicleKey, vin, make, model, modelYear, trim, color, isPrimary, odometer) y count. Úsala para mostrar vehículos o iniciar servicios.',
			'Cargando vehículos...',
			'Vehículos cargados',
		],
	],
	get_vehicle_details: [
		[
			'Get Vehicle',
			'Looks up an owned vehicle by vehicleKey (VIN from get_customer_vehicles). Always present all available year, make, model, trim, odometer with its canonical unit, and VIN.',
			'Looking up vehicle...',
			'Vehicle found',
		],
		[
			'Consultar veículo',
			'Consulta um veículo próprio por vehicleKey (VIN de get_customer_vehicles). Sempre apresente todos os dados disponíveis: ano, marca, modelo, versão, hodômetro com unidade canônica e VIN.',
			'Consultando veículo...',
			'Veículo encontrado',
		],
		[
			'Consultar vehículo',
			'Consulta un vehículo propio por vehicleKey (VIN de get_customer_vehicles). Presenta todos los datos disponibles: año, marca, modelo, versión, odómetro con unidad canónica y VIN.',
			'Consultando vehículo...',
			'Vehículo encontrado',
		],
	],
	get_service_operations: [
		[
			'Get Service Options',
			'Fetches services for required dealerId and vin. Optional mileage (0–200000) with mileageUnit (mi/km) returns simulated nearest maintenance intervals; without mileage returns serviceOperations. includePackages defaults to false. Uses the vehicle market unit if mileageUnit is omitted.',
			'Loading services...',
			'Services loaded',
		],
		[
			'Consultar opções de serviço',
			'Consulta serviços para dealerId e vin obrigatórios. mileage opcional (0–200000) com mileageUnit (mi/km) retorna intervalos próximos simulados; sem mileage retorna serviceOperations. includePackages é false por padrão. Usa a unidade de mercado do veículo se mileageUnit for omitida.',
			'Carregando serviços...',
			'Serviços carregados',
		],
		[
			'Consultar opciones de servicio',
			'Consulta servicios para dealerId y vin obligatorios. mileage opcional (0–200000) con mileageUnit (mi/km) devuelve intervalos cercanos simulados; sin mileage devuelve serviceOperations. includePackages es false por defecto. Usa la unidad de mercado del vehículo si se omite mileageUnit.',
			'Cargando servicios...',
			'Servicios cargados',
		],
	],
	get_booking_options: [
		[
			'Get Booking Options',
			'Fetches advisors and transportationOptions for required dealerId and opCodeIDs (at least one), with optional vin. Called only by the booking wizard, not directly by the model.',
			'Loading booking options...',
			'Booking options loaded',
		],
		[
			'Consultar opções de agendamento',
			'Consulta advisors e transportationOptions para dealerId e opCodeIDs obrigatórios (ao menos um), com vin opcional. Chamada apenas pelo assistente, não diretamente pelo modelo.',
			'Carregando opções de agendamento...',
			'Opções de agendamento carregadas',
		],
		[
			'Consultar opciones de reserva',
			'Consulta advisors y transportationOptions para dealerId y opCodeIDs obligatorios (al menos uno), con vin opcional. Solo debe llamarla el asistente, no directamente el modelo.',
			'Cargando opciones de reserva...',
			'Opciones de reserva cargadas',
		],
	],
} as const;

export function schedulingToolText(
	tool: keyof typeof toolCopy,
	field: 'title' | 'description' | 'invoking' | 'invoked',
): string {
	const locale = resolveLocale();
	const language = locale === 'pt-BR' ? 1 : locale === 'es-MX' ? 2 : 0;
	const index = { title: 0, description: 1, invoking: 2, invoked: 3 }[field];
	const text = toolCopy[tool][language][index];
	if (
		field !== 'description' ||
		![
			'start_booking',
			'start_update',
			'start_cancellation',
			'get_customer_vehicles',
			'get_service_operations',
		].includes(tool)
	)
		return text;
	const localeInstructions = [
		'Always supply conversationLocale from the language used or explicitly requested by the user (pt-BR, en-US, es-MX), never from the host UI. Conversation language takes priority over host and deployment settings.',
		'Sempre envie conversationLocale conforme o idioma usado ou solicitado pelo usuário (pt-BR, en-US, es-MX), nunca conforme a interface do host. O idioma da conversa tem prioridade sobre host e deploy.',
		'Envía siempre conversationLocale según el idioma usado o solicitado por el usuario (pt-BR, en-US, es-MX), nunca según la interfaz del host. El idioma de la conversación tiene prioridad sobre el host y el despliegue.',
	];
	return `${text} ${localeInstructions[language]}`;
}

/** Preserve the OAuth challenge and only replace its application-owned plain text. */
export function schedulingAuthChallenge(locale: string) {
	const response = createAuthChallengeResponse();
	return {
		...response,
		content: [
			{
				type: 'text' as const,
				text:
					(normalizeLocale(locale) ?? 'en-US') === 'en-US'
						? response.content[0].text
						: backendMessage('common.signIn', locale),
			},
		],
	};
}

/** Read-time labels only: never overwrite historical prices or canonical/customer-owned fields. */
export async function localizeAppointment(appointment: Appointment, locale: string): Promise<Appointment> {
	const service = requireProvider('service');
	const services = await service.services(locale);
	const transports = await service.transportOptions(locale);
	return {
		...appointment,
		...(appointment.serviceOperations && {
			serviceOperations: appointment.serviceOperations.map((operation) => {
				const current = services.find((service) => service.opCodeID === operation.opCodeID);
				if (!current) return operation;
				return {
					...operation,
					opCodeDescription: current.opCodeDescription,
					serviceOperationsDescription: current.serviceOperationsDescription,
				};
			}),
		}),
		...(appointment.transport && {
			transport: {
				...appointment.transport,
				name:
					transports.find((transport) => transport.code === appointment.transport?.code)?.name ??
					appointment.transport.name,
			},
		}),
	};
}
