import '../shared/main.css';

import type { Operation } from '@openautoforum/standards/scheduling';
import type {
	GetServiceOptionsByMileageOutput,
	GetServiceOptionsOutput,
} from '@openautoforum/standards/scheduling/operations';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useIntl } from 'react-intl';
import { Badge } from '../shared/components/ui/index.js';
import { IntlWrapper } from '../shared/i18n/index.js';
import {
	MCPAppProvider,
	useMCPAppContext,
	useToolOutput,
	WidgetEmptyState,
	WidgetLoadingState,
	WidgetShell,
} from '../shared/index.js';
import {
	formatCurrencyPrecise,
	formatLaborHoursString,
	formatMileage,
	getSchedulerFormatterOptions,
} from '../shared/utils/index.js';

export function ServiceCard({ service }: { service: Operation }) {
	const intl = useIntl();
	const message = (id: string) => intl.formatMessage({ id });
	const priceDisplay =
		service.price === undefined
			? null
			: service.price === 0
				? message('schedulerList.services.free')
				: formatCurrencyPrecise(service.price, getSchedulerFormatterOptions(intl.locale));
	const laborDisplay =
		service.laborHours === undefined ? null : formatLaborHoursString(service.laborHours, intl.locale);

	return (
		<div className="p-4 rounded-xl border border-subtle bg-surface">
			<div className="flex items-start justify-between gap-2">
				<h3 className="heading-sm flex-1">{service.opCodeDescription ?? service.opCodeID}</h3>
				{service.maintenance && (
					<Badge color="info" className="shrink-0">
						{message('schedulerList.services.maintenance')}
					</Badge>
				)}
				{service.validation && !service.maintenance && (
					<Badge color="secondary" className="shrink-0">
						{message('schedulerList.services.inspection')}
					</Badge>
				)}
			</div>
			{service.serviceOperationsDescription && (
				<p className="mt-2 text-sm text-secondary">{service.serviceOperationsDescription}</p>
			)}
			{(priceDisplay !== null || laborDisplay !== null) && (
				<div className="mt-3 flex gap-4 text-sm">
					{priceDisplay !== null && (
						<div>
							<span className="text-secondary">{message('schedulerList.services.price')} </span>
							<span className="text-primary font-medium">{priceDisplay}</span>
						</div>
					)}
					{laborDisplay !== null && (
						<div>
							<span className="text-secondary">{message('schedulerList.services.labor')} </span>
							<span className="text-primary font-medium">{laborDisplay}</span>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

function ServiceGroup({ title, serviceList }: { title: string; serviceList: Operation[] }) {
	return (
		<div>
			<h3 className="text-sm font-semibold text-secondary mb-2">{title}</h3>
			<div className="flex flex-col gap-3">
				{serviceList.map((service) => (
					<ServiceCard key={service.opCodeID} service={service} />
				))}
			</div>
		</div>
	);
}

function isMileageOutput(
	output: GetServiceOptionsOutput | GetServiceOptionsByMileageOutput,
): output is GetServiceOptionsByMileageOutput {
	return 'servicesAtClosestIntervals' in output;
}

export function ServiceListWidgetContent() {
	const intl = useIntl();
	const mcp = useMCPAppContext();
	const output = useToolOutput<GetServiceOptionsOutput | GetServiceOptionsByMileageOutput>();
	const message = (id: string) => intl.formatMessage({ id });
	const options = getSchedulerFormatterOptions(intl.locale);
	// intervalMileage is always miles. Prefer the explicit kilometer field only
	// in kilometer markets; never relabel the mileage number as kilometers.
	const intervalLabel = (interval: { intervalMileage?: number; intervalKilometers?: number }) =>
		formatMileage(
			options.distanceUnit === 'km' && interval.intervalKilometers !== undefined
				? { value: interval.intervalKilometers, uom: 'km' }
				: interval.intervalMileage,
			options,
		);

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
		return <WidgetLoadingState description={message('schedulerList.services.loading')} />;
	}
	if (isMileageOutput(output)) {
		const intervals = output.servicesAtClosestIntervals;
		if (!intervals.some((interval) => interval.serviceOperations.length > 0)) {
			return (
				<WidgetEmptyState
					title={message('schedulerList.services.noRecommendations')}
					description={message('schedulerList.services.noRecommendationsDescription')}
				/>
			);
		}
		const basedOn = output.vehicleMaintenanceInterval && intervalLabel(output.vehicleMaintenanceInterval);
		return (
			<WidgetShell className="p-4">
				<div className="mb-4">
					<h2 className="heading-sm">{message('schedulerList.services.recommended')}</h2>
					{basedOn && (
						<p className="text-sm text-secondary mt-1">
							{intl.formatMessage({ id: 'schedulerList.services.basedOn' }, { interval: basedOn })}
						</p>
					)}
				</div>
				<div className="flex flex-col gap-6">
					{intervals.map((interval) =>
						interval.serviceOperations.length > 0 ? (
							<ServiceGroup
								key={interval.intervalMileage}
								title={intl.formatMessage(
									{ id: 'schedulerList.services.interval' },
									{ interval: intervalLabel(interval) },
								)}
								serviceList={interval.serviceOperations}
							/>
						) : null,
					)}
				</div>
			</WidgetShell>
		);
	}
	if (!output.serviceOperations?.length) {
		return (
			<WidgetEmptyState
				title={message('schedulerList.services.emptyTitle')}
				description={message('schedulerList.services.emptyDescription')}
			/>
		);
	}
	return (
		<WidgetShell className="p-4">
			<div className="mb-4">
				<h2 className="heading-sm">
					{intl.formatMessage({ id: 'schedulerList.services.count' }, { count: output.serviceOperations.length })}
				</h2>
				<p className="text-sm text-secondary mt-1">{message('schedulerList.services.available')}</p>
			</div>
			<div className="flex flex-col gap-3">
				{output.serviceOperations.map((service) => (
					<ServiceCard key={service.opCodeID} service={service} />
				))}
			</div>
		</WidgetShell>
	);
}

function ServiceListWidget() {
	return (
		<MCPAppProvider name="service-list">
			<IntlWrapper>
				<ServiceListWidgetContent />
			</IntlWrapper>
		</MCPAppProvider>
	);
}

const rootElement = typeof document === 'undefined' ? null : document.getElementById('root');
if (rootElement) {
	createRoot(rootElement).render(
		<StrictMode>
			<ServiceListWidget />
		</StrictMode>,
	);
}
