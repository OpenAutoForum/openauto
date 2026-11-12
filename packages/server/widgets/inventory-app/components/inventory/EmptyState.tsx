import { useIntl } from 'react-intl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../shared/components/ui/Card.js';
import type { SearchInput } from '../../types/inventory.js';
import { filterCopy } from '../../utils/filter-copy.js';
import { clearInventoryCriteria } from '../../utils/search-request.js';

export function EmptyState({
	reason,
	brandName,
	request,
	onRequestChange,
	disabled,
}: {
	reason?: string;
	brandName?: string;
	request?: SearchInput;
	onRequestChange?: (request: SearchInput) => void;
	disabled?: boolean;
}) {
	const intl = useIntl();
	const title = intl.formatMessage({
		id: 'inventory.empty.title',
		defaultMessage: 'No inventory matched',
	});
	const description =
		reason ??
		(brandName
			? intl.formatMessage(
					{
						id: 'inventory.empty.description',
						defaultMessage: 'No {brand} vehicles matched your search criteria.',
					},
					{ brand: brandName },
				)
			: intl.formatMessage({
					id: 'inventory.empty.description.neutral',
					defaultMessage: 'No vehicles matched your search criteria.',
				}));
	const copy = filterCopy(intl.locale);
	const remove = (field: 'maxPrice' | 'bodyStyles') => {
		if (!request) return;
		const next = { ...request };
		delete next[field];
		onRequestChange?.(next);
	};

	return (
		<Card className="flex min-h-70 flex-col justify-center border-dashed bg-surface-secondary text-center">
			<CardHeader className="items-center px-6 pb-2">
				<CardTitle className="text-lg">{title}</CardTitle>
				<CardDescription className="max-w-md">{description}</CardDescription>
			</CardHeader>
			<CardContent className="px-6 pt-0">
				<p className="mx-auto max-w-md text-sm text-secondary">{copy.emptyHint}</p>
				{request && onRequestChange && (
					<div className="mt-4 flex flex-wrap justify-center gap-2">
						{request.maxPrice != null && (
							<button
								type="button"
								className="inventory-control"
								disabled={disabled}
								onClick={() => remove('maxPrice')}
							>
								{copy.removeBudget}
							</button>
						)}
						{!!request.bodyStyles?.length && (
							<button
								type="button"
								className="inventory-control"
								disabled={disabled}
								onClick={() => remove('bodyStyles')}
							>
								{copy.removeCategory}
							</button>
						)}
						<button
							type="button"
							className="inventory-control"
							disabled={disabled}
							onClick={() => onRequestChange(clearInventoryCriteria(request))}
						>
							{intl.formatMessage({ id: 'inventory.filters.clearAll' })}
						</button>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
