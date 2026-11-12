export function browserCopy(locale: string) {
	const pt = locale.startsWith('pt');
	const es = locale.startsWith('es');
	return {
		found: (n: number) =>
			pt
				? n === 0
					? 'Nenhum veículo encontrado'
					: `${n} veículo${n === 1 ? '' : 's'} encontrado${n === 1 ? '' : 's'}`
				: es
					? `${n} vehículos encontrados`
					: `${n} vehicle${n === 1 ? '' : 's'} found`,
		loaded: (n: number) => (pt ? `${n} opções carregadas` : es ? `${n} opciones cargadas` : `${n} options loaded`),
		loadMore: pt ? 'Carregar mais veículos' : es ? 'Cargar más vehículos' : 'Load more vehicles',
		moreLocal: pt
			? 'Mostrar mais opções carregadas'
			: es
				? 'Mostrar más opciones cargadas'
				: 'Show more loaded options',
		failed: pt
			? 'Não foi possível atualizar. Os resultados anteriores continuam exibidos.'
			: es
				? 'No se pudo actualizar. Se muestran los resultados anteriores.'
				: 'Could not update. Previous results are still displayed.',
		retry: pt ? 'Tentar novamente' : es ? 'Reintentar' : 'Try again',
		compare: pt ? 'Comparar' : es ? 'Comparar' : 'Compare',
		compareTitle: pt
			? 'Comparar anúncios selecionados'
			: es
				? 'Comparar anuncios seleccionados'
				: 'Compare selected listings',
		select: pt ? 'Selecionar para comparar' : es ? 'Seleccionar para comparar' : 'Select to compare',
		remove: pt ? 'Remover' : es ? 'Quitar' : 'Remove',
		close: pt ? 'Voltar aos resultados' : es ? 'Volver a resultados' : 'Back to results',
		limit: pt
			? 'Selecione de 2 a 3 anúncios para comparar.'
			: es
				? 'Selecciona de 2 a 3 anuncios para comparar.'
				: 'Select 2 to 3 listings to compare.',
		missing: pt ? 'Não informado' : es ? 'No informado' : 'Not provided',
		outside: pt ? 'Fora dos resultados atuais' : es ? 'Fuera de los resultados actuales' : 'Outside current results',
		ask: pt
			? 'Perguntar no chat sobre este veículo'
			: es
				? 'Preguntar en el chat sobre este vehículo'
				: 'Ask in chat about this vehicle',
		askCompare: pt
			? 'Perguntar no chat sobre os selecionados'
			: es
				? 'Preguntar en el chat sobre la selección'
				: 'Ask in chat about selected listings',
		chatFailed: pt
			? 'Não foi possível abrir a conversa. Tente novamente.'
			: es
				? 'No se pudo abrir la conversación. Reinténtalo.'
				: 'Could not open the conversation. Try again.',
		rows: pt
			? ['Preço', 'Ano', 'Versão', 'Condição', 'Quilometragem', 'Câmbio', 'Combustível', 'Concessionária']
			: es
				? ['Precio', 'Año', 'Versión', 'Condición', 'Kilometraje', 'Transmisión', 'Combustible', 'Concesionario']
				: ['Price', 'Year', 'Trim', 'Condition', 'Mileage', 'Transmission', 'Fuel', 'Dealer'],
	};
}
