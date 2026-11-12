/**
 * useInventoryCoordinator — thin search/detail coordination layer.
 *
 * Keeps the search and detail controllers independent while handling the
 * cross-cutting behavior.
 */

import { useEffect, useRef } from 'react';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
import type { InventoryVehicleSummary } from '../types/inventory.js';
import { buildInventoryModelContext, type SearchInputContext, type SearchState } from '../utils/model-context.js';
import type { DetailState } from './useDetailController.js';

type UseInventoryCoordinatorArgs = {
	searchState: SearchState;
	searchInput: SearchInputContext;
	searchGeneration: number;
	selectedVehicleKey?: string;
	comparedVehicles?: InventoryVehicleSummary[];
	detailState: DetailState;
	invalidateDetailCache: () => void;
	loadDetail: (vehicleKey: string) => void;
};

function getSearchGenerationSignature(searchGeneration: number) {
	return String(searchGeneration);
}

export function useInventoryCoordinator({
	searchState,
	searchInput,
	searchGeneration,
	selectedVehicleKey,
	comparedVehicles,
	detailState,
	invalidateDetailCache,
	loadDetail,
}: UseInventoryCoordinatorArgs) {
	const { app } = useMCPApp();
	const latestCallbacksRef = useRef({ invalidateDetailCache, loadDetail });
	const previousResultSetSignatureRef = useRef<string | null>(null);
	const previousModelContextSignatureRef = useRef<string | null>(null);

	useEffect(() => {
		latestCallbacksRef.current = { invalidateDetailCache, loadDetail };
	}, [invalidateDetailCache, loadDetail]);

	useEffect(() => {
		const resultSetSignature = getSearchGenerationSignature(searchGeneration);
		if (previousResultSetSignatureRef.current === resultSetSignature) return;

		previousResultSetSignatureRef.current = resultSetSignature;
		latestCallbacksRef.current.invalidateDetailCache();

		if (selectedVehicleKey && searchState.vehicles.some((vehicle) => vehicle.vehicleKey === selectedVehicleKey)) {
			latestCallbacksRef.current.loadDetail(selectedVehicleKey);
		}
	}, [searchGeneration, searchState.vehicles, selectedVehicleKey]);

	useEffect(() => {
		if (!app) return;

		const context = buildInventoryModelContext({
			searchState,
			searchInput,
			selectedVehicleKey,
			comparedVehicles,
			detailState,
		});
		const signature = JSON.stringify(context);

		if (previousModelContextSignatureRef.current === signature) return;
		previousModelContextSignatureRef.current = signature;

		void app
			.updateModelContext({
				content: [{ type: 'text', text: signature }],
			})
			.catch((error) => {
				console.warn('[inventory] model context update failed', error);
			});
	}, [app, detailState, searchInput, searchState, selectedVehicleKey, comparedVehicles]);
}
