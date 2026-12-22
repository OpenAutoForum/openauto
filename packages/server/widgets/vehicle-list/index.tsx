import '../shared/main.css';

import type { CustomerVehicle } from '@openautoforum/standards/customer';
import type { ListCustomerVehiclesOutput } from '@openautoforum/standards/customer/operations';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useIntl } from 'react-intl';
import { Badge, Button } from '../shared/components/ui/index.js';
import { IntlWrapper } from '../shared/i18n/index.js';
import {
	MCPAppProvider,
	useMCPApp,
	useMCPAppContext,
	useToolOutput,
	WidgetEmptyState,
	WidgetLoadingState,
	WidgetShell,
} from '../shared/index.js';
import { formatMileage, getSchedulerFormatterOptions } from '../shared/utils/index.js';

function getVehicleDisplayName(vehicle: CustomerVehicle): string {
	const base = `${vehicle.modelYear} ${vehicle.make} ${vehicle.model}`;
	return vehicle.trim ? `${base} ${vehicle.trim}` : base;
}

export function VehicleCard({ vehicle }: { vehicle: CustomerVehicle }) {
	const mcp = useMCPApp();
	const intl = useIntl();
	const [actionError, setActionError] = useState(false);
	const message = (id: string) => intl.formatMessage({ id });
	const displayName = getVehicleDisplayName(vehicle);
	const mileageDisplay =
		formatMileage(vehicle.odometer, getSchedulerFormatterOptions(intl.locale)) ?? message('schedulerList.notAvailable');

	const handleCheckServices = async () => {
		if (!mcp.app) return;
		setActionError(false);
		try {
			await mcp.app.sendMessage({
				role: 'user',
				content: [
					{
						type: 'text',
						text: intl.formatMessage(
							{ id: 'schedulerList.vehicles.checkServicesPrompt' },
							{ vehicle: displayName, mileage: mileageDisplay },
						),
					},
				],
			});
		} catch {
			setActionError(true);
		}
	};

	return (
		<li className="min-w-0 p-3 rounded-xl border border-subtle bg-surface grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
			<div className="min-w-0">
				<div className="flex items-start justify-between gap-2">
					<h3 className="heading-sm min-w-0 flex-1 break-words">{displayName}</h3>
					{vehicle.isPrimary && (
						<Badge color="success" className="flex-shrink-0">
							{message('schedulerList.vehicles.primary')}
						</Badge>
					)}
				</div>
				<div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{vehicle.color && (
						<div className="flex min-w-0 gap-2">
							<span className="text-secondary">{message('schedulerList.vehicles.color')}</span>
							<span className="text-primary break-words min-w-0">{vehicle.color}</span>
						</div>
					)}
					{vehicle.odometer !== undefined && (
						<div className="flex min-w-0 gap-2">
							<span className="text-secondary">{message('schedulerList.vehicles.mileage')}</span>
							<span className="text-primary">{mileageDisplay}</span>
						</div>
					)}
				</div>
				<p className="mt-2 text-xs text-tertiary font-mono break-all">
					{message('schedulerList.vehicles.vin')}: {vehicle.vin}
				</p>
			</div>
			<div className="flex flex-col gap-2">
				{vehicle.odometer !== undefined && (
					<Button
						size="2xl"
						variant="solid"
						color="secondary"
						onClick={handleCheckServices}
						aria-label={intl.formatMessage(
							{ id: 'schedulerList.vehicles.checkServicesAria' },
							{ vehicle: displayName },
						)}
						block
					>
						{message('schedulerList.vehicles.checkServices')}
					</Button>
				)}
				{actionError && (
					<p role="alert" className="text-sm text-secondary">
						{message('schedulerList.actionError')}
					</p>
				)}
			</div>
		</li>
	);
}

export function VehicleListWidgetContent() {
	const intl = useIntl();
	const mcp = useMCPAppContext();
	const output = useToolOutput<ListCustomerVehiclesOutput>();
	const message = (id: string) => intl.formatMessage({ id });
	if (mcp?.error || mcp?.isCancelled || mcp?.toolResult?.isError || (output && 'error' in output)) {
		return (
			<div role="alert">
				<WidgetEmptyState
					title={message('schedulerList.errorTitle')}
					description={message('schedulerList.errorDescription')}
				/>
			</div>
		);
	}
	if (!output) {
		return <WidgetLoadingState description={message('schedulerList.vehicles.loading')} />;
	}
	if (!output.vehicles?.length) {
		return (
			<WidgetEmptyState
				title={message('schedulerList.vehicles.emptyTitle')}
				description={message('schedulerList.vehicles.emptyDescription')}
			/>
		);
	}
	return (
		<WidgetShell className="p-4">
			<div className="mb-4">
				<h2 className="heading-sm">
					{intl.formatMessage(
						{ id: 'schedulerList.vehicles.count' },
						{ count: output.count ?? output.vehicles.length },
					)}
				</h2>
				<p className="text-sm text-secondary mt-1">{message('schedulerList.vehicles.registered')}</p>
			</div>
			<ul className="flex flex-col gap-3">
				{output.vehicles.map((vehicle) => (
					<VehicleCard key={vehicle.vehicleKey} vehicle={vehicle} />
				))}
			</ul>
		</WidgetShell>
	);
}

function VehicleListWidget() {
	return (
		<MCPAppProvider name="vehicle-list">
			<IntlWrapper>
				<VehicleListWidgetContent />
			</IntlWrapper>
		</MCPAppProvider>
	);
}

const rootElement = typeof document === 'undefined' ? null : document.getElementById('root');
if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<VehicleListWidget />
		</StrictMode>,
	);
}
