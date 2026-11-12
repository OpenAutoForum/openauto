import { useCallback, useEffect, useRef, useState } from 'react';

export type WidgetRoute =
	| { view: 'list' }
	| { view: 'details'; vehicleKey: string }
	| { view: 'contact'; vehicleKey: string }
	| { view: 'contact-success'; vehicleKey: string };

function normalizeVehicleKey(value: string | undefined) {
	return value ? decodeURIComponent(value) : '';
}

function buildHash(route: WidgetRoute) {
	if (route.view === 'list') return '#inventory';

	const encodedVehicleKey = encodeURIComponent(route.vehicleKey);

	if (route.view === 'details') return `#inventory/vehicle/${encodedVehicleKey}`;
	if (route.view === 'contact') return `#inventory/vehicle/${encodedVehicleKey}/contact`;

	return `#inventory/vehicle/${encodedVehicleKey}/contact/success`;
}

function parseHash(hash: string): WidgetRoute | null {
	const normalizedHash = hash.trim().replace(/^#/, '');
	if (!normalizedHash) return null;

	const segments = normalizedHash.split('/').filter(Boolean);
	if (segments[0] !== 'inventory') return null;
	if (segments.length === 1) return { view: 'list' };
	if (segments[1] !== 'vehicle') return { view: 'list' };

	const vehicleKey = normalizeVehicleKey(segments[2]);
	if (!vehicleKey) return { view: 'list' };
	if (segments.length === 3) return { view: 'details', vehicleKey };
	if (segments[3] !== 'contact') return { view: 'details', vehicleKey };
	if (segments[4] === 'success') return { view: 'contact-success', vehicleKey };

	return { view: 'contact', vehicleKey };
}

export function useWidgetNavigation(initialRoute: WidgetRoute) {
	const initialRouteRef = useRef(initialRoute);
	const [route, setRoute] = useState<WidgetRoute>(() => parseHash(window.location.hash) ?? initialRoute);

	useEffect(() => {
		const nextRoute = parseHash(window.location.hash) ?? initialRouteRef.current;
		const nextHash = buildHash(nextRoute);

		if (window.location.hash !== nextHash) {
			window.history.replaceState({ inventoryRoute: nextRoute }, '', nextHash);
		}

		setRoute(nextRoute);
	}, []);

	useEffect(() => {
		const handleRouteChange = () => {
			setRoute(parseHash(window.location.hash) ?? initialRouteRef.current);
		};

		window.addEventListener('popstate', handleRouteChange);
		window.addEventListener('hashchange', handleRouteChange);

		return () => {
			window.removeEventListener('popstate', handleRouteChange);
			window.removeEventListener('hashchange', handleRouteChange);
		};
	}, []);

	const navigate = useCallback((nextRoute: WidgetRoute, options?: { replace?: boolean }) => {
		const nextHash = buildHash(nextRoute);
		const state = { inventoryRoute: nextRoute };

		if (options?.replace) {
			window.history.replaceState(state, '', nextHash);
		} else {
			window.history.pushState(state, '', nextHash);
		}

		setRoute(nextRoute);
	}, []);

	return { route, navigate };
}
