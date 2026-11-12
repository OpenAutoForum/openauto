import { useMCPAppContext } from './use-mcp-app.js';

export function useTheme(): 'light' | 'dark' {
	const mcp = useMCPAppContext();
	return mcp?.hostContext?.theme ?? 'light';
}
