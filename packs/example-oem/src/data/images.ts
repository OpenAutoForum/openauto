/** Pack-relative model artwork in `assets/`; the server resolves `/pack-assets/` against its baseUrl. */
export function modelImagePath(model: string): string {
	return `/pack-assets/${model.toLowerCase().replace(/\s+/g, '-')}.svg`;
}
