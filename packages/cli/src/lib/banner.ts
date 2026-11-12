export interface BannerInput {
	url: string;
	packName: string;
	tunnel: boolean;
	demoUsers: { email: string; displayName: string }[];
}

export function renderBanner({ url, packName, tunnel, demoUsers }: BannerInput): string[] {
	const accounts =
		demoUsers.length > 0
			? demoUsers.map((user) => `    ${user.email}  (${user.displayName})`)
			: ['    (this pack has no demo accounts)'];
	return [
		'',
		`  Open Auto is running: ${packName}`,
		'',
		`  MCP URL   ${url}/mcp`,
		'',
		'  Demo accounts (demo data only; any password works):',
		...accounts,
		'',
		'  Add it to ChatGPT:',
		'    1. Settings → Apps & Connectors → Advanced → turn on Developer mode',
		'    2. Create connector → paste the MCP URL above',
		'    3. Authentication: OAuth → sign in with a demo account',
		...(tunnel ? ['', '  The URL changes on every start — re-add the connector after a restart.'] : []),
		'',
		'  Ctrl+C to stop.',
		'',
	];
}
