import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Button } from '../../../shared/components/ui/Button.js';
import type { AvailableInventoryFilters, SearchInput } from '../../types/inventory.js';
import { filterCopy } from '../../utils/filter-copy.js';
import { formatLabelFromIdentifier } from '../../utils/formatters.js';
import { budgetValidationError, parseLocaleBudget } from '../../utils/locale-budget.js';
import { clearInventoryCriteria } from '../../utils/search-request.js';

type ArrayField =
	| 'makes'
	| 'models'
	| 'modelYears'
	| 'trims'
	| 'bodyStyles'
	| 'fuelTypes'
	| 'driveTrains'
	| 'transmissions'
	| 'exteriorColors'
	| 'interiorColors'
	| 'productStates'
	| 'inventoryStatuses';
const arrayFields: ArrayField[] = [
	'makes',
	'models',
	'modelYears',
	'trims',
	'bodyStyles',
	'fuelTypes',
	'driveTrains',
	'transmissions',
	'exteriorColors',
	'interiorColors',
	'productStates',
	'inventoryStatuses',
];
const namedFields = new Set<ArrayField>(['makes', 'models', 'modelYears', 'trims', 'exteriorColors', 'interiorColors']);
const clean = (request: SearchInput): SearchInput =>
	Object.fromEntries(Object.entries(request).filter(([, value]) => value !== undefined));

export function InventoryFilters({
	request,
	available,
	disabled,
	currencyCode,
	onChange,
}: {
	request: SearchInput;
	available?: AvailableInventoryFilters;
	disabled?: boolean;
	currencyCode: string;
	onChange: (request: SearchInput) => void;
}) {
	const intl = useIntl();
	const copy = filterCopy(intl.locale);
	const id = useId();
	const dialog = useRef<HTMLDialogElement>(null);
	const trigger = useRef<HTMLButtonElement | null>(null);
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState<SearchInput>(request);
	const [budgetInput, setBudgetInput] = useState('');
	const budgetField = useRef<HTMLInputElement>(null);
	const budgetErrorKind = budgetValidationError(budgetInput, intl.locale, draft.minPrice);
	const budgetError =
		budgetErrorKind === 'format' ? copy.invalidBudget : budgetErrorKind === 'range' ? copy.invalidRange : '';
	useEffect(() => {
		budgetField.current?.setCustomValidity(budgetError);
	}, [budgetError]);
	const [query, setQuery] = useState('');
	const [all, setAll] = useState(false);
	const msg = (key: string) => intl.formatMessage({ id: `inventory.filters.${key}` });
	const label = (field: string, value: string) =>
		intl.formatMessage({
			id: `inventory.${field}.${value}`,
			defaultMessage: formatLabelFromIdentifier(value) ?? value,
		});
	const money = (value: number) =>
		intl.formatNumber(value, {
			style: 'currency',
			currency: currencyCode,
			maximumFractionDigits: 0,
		});
	const patch = (values: Partial<SearchInput>) => onChange(clean({ ...request, ...values }));
	const updateDraft = (values: Partial<SearchInput>) => setDraft((previous) => clean({ ...previous, ...values }));
	const close = () => {
		dialog.current?.close();
		setOpen(false);
		trigger.current?.focus();
	};
	useEffect(() => {
		if (open && !dialog.current?.open) dialog.current?.showModal();
	}, [open]);
	// A new host search supersedes any unconfirmed changes in an open panel.
	useEffect(() => {
		setDraft(request);
		setBudgetInput(request.maxPrice == null ? '' : intl.formatNumber(request.maxPrice, { maximumFractionDigits: 2 }));
	}, [request, intl]);
	const show = (button: HTMLButtonElement) => {
		trigger.current = button;
		setDraft(request);
		setBudgetInput(request.maxPrice == null ? '' : intl.formatNumber(request.maxPrice, { maximumFractionDigits: 2 }));
		setQuery('');
		setAll(false);
		setOpen(true);
	};
	const counts = new Map(available?.makeCounts?.map((item) => [item.make, item.count]));
	const valuesFor = (field: ArrayField, current: SearchInput = request) => [
		...new Set([...(available?.[field] ?? []), ...(current[field] ?? [])]),
	];
	const makes = valuesFor('makes').sort((a, b) => a.localeCompare(b));
	const options = makes.filter((make) =>
		make.toLocaleLowerCase(intl.locale).includes(query.toLocaleLowerCase(intl.locale)),
	);
	const visible = query || all ? options : options.slice(0, 6);
	const selected = request.makes ?? [];
	const brandLabel =
		selected.length === 1
			? selected[0]
			: selected.length
				? intl.formatMessage({ id: 'inventory.filters.selectedMakes' }, { count: selected.length })
				: msg('allMakes');
	const budgetValues = [
		...new Set([
			...(currencyCode === 'BRL' ? [80000, 100000, 150000, 200000, 250000] : [25000, 30000, 35000, 50000]),
			...(request.maxPrice != null ? [request.maxPrice] : []),
		]),
	].sort((a, b) => a - b);
	const extraCount = ['models', 'modelYears', 'trims', 'fuelTypes', 'transmissions'].filter(
		(field) => (request[field as ArrayField]?.length ?? 0) > 0,
	).length;
	const select = (name: string, value: string, values: Array<[string, string]>, onSelect: (value: string) => void) => (
		<span className="inventory-select">
			<select
				name={name}
				id={`${id}-${name}`}
				className="inventory-control"
				value={value}
				onChange={(event) => onSelect(event.target.value)}
			>
				{values.map(([key, text]) => (
					<option key={key} value={key}>
						{text}
					</option>
				))}
			</select>
			<ChevronDown size={16} aria-hidden />
		</span>
	);
	const facet = (
		field: ArrayField,
		title: string,
		any: string,
		current: SearchInput,
		change: (values: Partial<SearchInput>) => void,
		translation?: string,
	) => {
		const values = valuesFor(field, current);
		if (!values.length) return null;
		const selectedValues = current[field] ?? [];
		const format = (value: string) =>
			translation
				? label(translation, value)
				: namedFields.has(field)
					? value
					: (formatLabelFromIdentifier(value) ?? value);
		return (
			<label htmlFor={`${id}-${field}`} key={field}>
				{title}
				{select(
					field,
					selectedValues.length > 1 ? '__current' : (selectedValues[0] ?? ''),
					[
						['', any],
						...(selectedValues.length > 1
							? [['__current', selectedValues.map(format).join(', ')] as [string, string]]
							: []),
						...values.map((value) => [value, format(value)] as [string, string]),
					],
					(value) => {
						if (value !== '__current') change({ [field]: value ? [value] : undefined });
					},
				)}
			</label>
		);
	};
	const chips = arrayFields.flatMap((field) =>
		(request[field] ?? []).map((value) => ({
			key: `${field}:${value}`,
			text:
				field === 'bodyStyles'
					? label('category', value)
					: field === 'productStates'
						? label('condition', value)
						: field === 'fuelTypes'
							? label('enum.fuelType', value)
							: namedFields.has(field)
								? value
								: (formatLabelFromIdentifier(value) ?? value),
			remove: () =>
				patch({
					[field]: request[field]?.filter((item) => item !== value).length
						? request[field]?.filter((item) => item !== value)
						: undefined,
				}),
		})),
	);
	for (const field of ['minPrice', 'maxPrice'] as const) {
		if (request[field] != null)
			chips.push({
				key: field,
				text: intl.formatMessage(
					{ id: `inventory.filters.${field === 'minPrice' ? 'from' : 'upTo'}` },
					{ price: money(request[field]) },
				),
				remove: () => patch({ [field]: undefined }),
			});
	}
	return (
		<fieldset className="inventory-filters" disabled={disabled} aria-label={msg('title')}>
			<div className="inventory-toolbar">
				{makes.length > 1 && (
					<label>
						{msg('make')}
						<button
							type="button"
							className="inventory-control inventory-make-trigger"
							aria-haspopup="dialog"
							aria-expanded={open}
							onClick={(event) => show(event.currentTarget)}
						>
							<span>{brandLabel}</span>
							<ChevronDown size={16} aria-hidden />
						</button>
					</label>
				)}
				{facet('bodyStyles', msg('category'), msg('allCategories'), request, patch, 'category')}
				<label htmlFor={`${id}-maxPrice`}>
					{msg('budget')}
					{select(
						'maxPrice',
						request.maxPrice?.toString() ?? '',
						[
							['', msg('anyPrice')],
							...budgetValues.map(
								(value) =>
									[String(value), intl.formatMessage({ id: 'inventory.filters.upTo' }, { price: money(value) })] as [
										string,
										string,
									],
							),
						],
						(value) => patch({ maxPrice: value ? Number(value) : undefined }),
					)}
				</label>
				{facet('productStates', msg('condition'), msg('anyCondition'), request, patch, 'condition')}
				<button
					className="inventory-control inventory-more"
					type="button"
					aria-haspopup="dialog"
					aria-expanded={open}
					onClick={(event) => show(event.currentTarget)}
				>
					<SlidersHorizontal size={16} aria-hidden />
					{msg('moreFilters')}
					{extraCount ? ` · ${extraCount}` : ''}
				</button>
			</div>
			<div className="inventory-sort">
				<label htmlFor={`${id}-sort`}>
					{msg('sort')}
					{select(
						'sort',
						request.sortBy ?? 'RELEVANCE',
						[
							['RELEVANCE', msg('recommended')],
							['PRICE_ASC', msg('lowestPrice')],
							['PRICE_DESC', msg('highestPrice')],
							['MODEL_YEAR', msg('newestYear')],
							...(request.latitude != null || request.postalCode || request.sortBy === 'DISTANCE'
								? [['DISTANCE', msg('nearest')] as [string, string]]
								: []),
						],
						(value) =>
							patch({
								sortBy: value,
								sortDirection: value === 'MODEL_YEAR' ? 'DESC' : 'ASC',
							}),
					)}
				</label>
			</div>
			{(request.postalCode || request.latitude != null) && (
				<p className="inventory-location text-xs text-secondary">
					{copy.location}:{' '}
					{request.postalCode ??
						`${intl.formatNumber(request.latitude ?? 0, { maximumFractionDigits: 2 })}, ${intl.formatNumber(request.longitude ?? 0, { maximumFractionDigits: 2 })}`}
					{request.maxDistance != null
						? ` · ${request.maxDistance} ${request.distanceUnit === 'KILOMETERS' ? 'km' : 'mi'}`
						: ''}
				</p>
			)}
			<dialog
				ref={dialog}
				className="inventory-filter-dialog"
				aria-labelledby={`${id}-dialog-title`}
				onCancel={() => setOpen(false)}
				onClose={() => {
					setOpen(false);
					trigger.current?.focus();
				}}
			>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						onChange(clean(draft));
						close();
					}}
				>
					<div className="inventory-picker-header">
						<h2 id={`${id}-dialog-title`}>{msg('moreFilters')}</h2>
						<button type="button" aria-label={copy.close} onClick={close}>
							<X size={18} aria-hidden />
						</button>
					</div>
					{makes.length > 1 && (
						<>
							<label className="inventory-picker-search">
								<Search size={16} aria-hidden />
								<input
									type="search"
									placeholder={msg('searchMakes')}
									aria-label={msg('searchMakes')}
									value={query}
									onChange={(event) => setQuery(event.target.value)}
								/>
							</label>
							<fieldset className="inventory-make-options">
								<legend>{msg('chooseMakes')}</legend>
								<p className="text-xs text-secondary">{msg('countsHint')}</p>
								{visible.map((make) => (
									<label key={make}>
										<input
											type="checkbox"
											checked={draft.makes?.includes(make) ?? false}
											disabled={counts.get(make) === 0 && !draft.makes?.includes(make)}
											onChange={(event) =>
												updateDraft({
													makes: event.target.checked
														? [...(draft.makes ?? []), make]
														: draft.makes?.filter((item) => item !== make),
												})
											}
										/>
										<span>{make}</span>
										{counts.has(make) && <small>{counts.get(make)}</small>}
									</label>
								))}
								{!visible.length && <p>{msg('noMakes')}</p>}
							</fieldset>
							<div className="inventory-picker-footer">
								<button type="button" className="inventory-clear" onClick={() => setAll(!all)}>
									{msg(all ? 'showLess' : 'allAvailableMakes')}
								</button>
								<button type="button" className="inventory-clear" onClick={() => updateDraft({ makes: undefined })}>
									{msg('clearSelection')}
								</button>
							</div>
						</>
					)}
					<div className="inventory-advanced-grid">
						{facet('models', copy.model, copy.any, draft, updateDraft)}
						{facet('modelYears', copy.year, copy.any, draft, updateDraft)}
						{facet('trims', copy.trim, copy.any, draft, updateDraft)}
						{facet('fuelTypes', copy.fuel, copy.any, draft, updateDraft, 'enum.fuelType')}
						{facet('transmissions', copy.transmission, copy.any, draft, updateDraft)}
						<label htmlFor={`${id}-customPrice`}>
							{copy.customBudget} ({currencyCode})
							<input
								ref={budgetField}
								id={`${id}-customPrice`}
								className="inventory-control"
								type="text"
								inputMode="decimal"
								aria-invalid={!!budgetError}
								aria-describedby={budgetError ? `${id}-budget-error` : undefined}
								value={budgetInput}
								onChange={(event) => {
									setBudgetInput(event.target.value);
									const parsed = parseLocaleBudget(event.target.value, intl.locale);
									if (parsed !== null) updateDraft({ maxPrice: parsed });
								}}
							/>
							{budgetError && (
								<small id={`${id}-budget-error`} className="text-danger" role="alert">
									{budgetError}
								</small>
							)}
						</label>
						{(request.postalCode || request.latitude != null) && (
							<label htmlFor={`${id}-radius`}>
								{copy.radius} ({request.distanceUnit === 'KILOMETERS' ? 'km' : 'mi'})
								<input
									id={`${id}-radius`}
									className="inventory-control"
									type="number"
									min="1"
									step="any"
									value={draft.maxDistance ?? ''}
									onChange={(event) =>
										updateDraft({
											maxDistance: event.target.value ? event.target.valueAsNumber : undefined,
										})
									}
								/>
								<small>{copy.locationHint}</small>
							</label>
						)}
					</div>
					<div className="inventory-picker-footer inventory-dialog-actions">
						<button type="button" className="inventory-control" onClick={close}>
							{copy.cancel}
						</button>
						<Button type="submit" pill={false}>
							{copy.apply}
						</Button>
					</div>
				</form>
			</dialog>
			{chips.length > 0 && (
				<div className="inventory-active-filters">
					{chips.map((chip) => (
						<button
							type="button"
							key={chip.key}
							className="inventory-filter-chip"
							aria-label={intl.formatMessage({ id: 'inventory.filters.remove' }, { filter: chip.text })}
							onClick={chip.remove}
						>
							{chip.text}
							<X size={14} aria-hidden />
						</button>
					))}
					<button type="button" className="inventory-clear" onClick={() => onChange(clearInventoryCriteria(request))}>
						{msg('clearAll')}
					</button>
				</div>
			)}
		</fieldset>
	);
}
