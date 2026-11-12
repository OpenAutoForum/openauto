/**
 * ImageCarousel — responsive image gallery
 *
 * Desktop: hero image with left/right arrows + vertical thumbnail strip
 * Mobile: horizontal swipe with scroll-snap + dot pagination
 *
 * No external dependencies — uses useState + scroll-snap + IntersectionObserver.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { PLACEHOLDER_IMAGE } from '../../assets/placeholders.js';

interface ImageCarouselProps {
	images: string[];
	alt: string;
	isDesktop: boolean;
}

type ImageItem = {
	id: string;
	src: string;
};

export function ImageCarousel({ images, alt, isDesktop }: ImageCarouselProps) {
	const safeImages = createImageItems(images.length > 0 ? images : [PLACEHOLDER_IMAGE]);
	const [activeIndex, setActiveIndex] = useState(0);

	if (isDesktop) {
		return <DesktopCarousel images={safeImages} alt={alt} activeIndex={activeIndex} onChangeIndex={setActiveIndex} />;
	}

	return <MobileCarousel images={safeImages} alt={alt} activeIndex={activeIndex} onChangeIndex={setActiveIndex} />;
}

function createImageItems(images: string[]): ImageItem[] {
	const counts = new Map<string, number>();
	return images.map((src) => {
		const count = counts.get(src) ?? 0;
		counts.set(src, count + 1);
		return { id: count === 0 ? src : `${src}#${count}`, src };
	});
}

/* ─── Desktop: hero + arrows + thumbnail strip ─────────────────────── */

function DesktopCarousel({
	images,
	alt,
	activeIndex,
	onChangeIndex,
}: {
	images: ImageItem[];
	alt: string;
	activeIndex: number;
	onChangeIndex: (index: number) => void;
}) {
	const copy = imageCopy(useIntl().locale);
	const hasPrev = activeIndex > 0;
	const hasNext = activeIndex < images.length - 1;

	return (
		<div className="flex gap-3">
			{/* Hero image with arrows */}
			<div className="relative flex min-w-0 flex-1 items-center justify-center bg-surface-secondary">
				<img
					src={images[activeIndex]?.src ?? PLACEHOLDER_IMAGE}
					alt={`${alt} ${activeIndex + 1} / ${images.length}`}
					className="h-85 w-full object-contain"
					onError={(e) => {
						e.currentTarget.src = PLACEHOLDER_IMAGE;
					}}
				/>

				{/* Left arrow */}
				{hasPrev && (
					<button
						type="button"
						onClick={() => onChangeIndex(activeIndex - 1)}
						className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface-overlay text-primary shadow-sm transition-colors hover:bg-surface"
						aria-label={copy.previous}
					>
						<ChevronLeftIcon />
					</button>
				)}

				{/* Right arrow */}
				{hasNext && (
					<button
						type="button"
						onClick={() => onChangeIndex(activeIndex + 1)}
						className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface-overlay text-primary shadow-sm transition-colors hover:bg-surface"
						aria-label={copy.next}
					>
						<ChevronRightIcon />
					</button>
				)}
			</div>

			{/* Vertical thumbnail strip */}
			{images.length > 1 && (
				<div className="flex w-25 flex-col gap-2 overflow-y-auto">
					{images.map((image, index) => (
						<button
							key={image.id}
							type="button"
							onClick={() => onChangeIndex(index)}
							className={`flex h-18 shrink-0 items-center justify-center rounded-lg border-2 bg-surface-secondary p-1 transition-colors ${
								index === activeIndex ? 'border-strong' : 'border-transparent hover:border-default'
							}`}
							aria-label={`${copy.view} ${index + 1}`}
							aria-pressed={index === activeIndex}
						>
							<img
								src={image.src}
								alt={`${alt} thumbnail ${index + 1}`}
								className="h-full w-full object-contain"
								loading="lazy"
								onError={(e) => {
									e.currentTarget.src = PLACEHOLDER_IMAGE;
								}}
							/>
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/* ─── Mobile: swipe + dot pagination ───────────────────────────────── */

function MobileCarousel({
	images,
	alt,
	activeIndex,
	onChangeIndex,
}: {
	images: ImageItem[];
	alt: string;
	activeIndex: number;
	onChangeIndex: (index: number) => void;
}) {
	const copy = imageCopy(useIntl().locale);
	const scrollRef = useRef<HTMLDivElement>(null);
	const observerRef = useRef<IntersectionObserver | null>(null);

	// Track which slide is most visible via IntersectionObserver
	const handleIntersection = useCallback(
		(entries: IntersectionObserverEntry[]) => {
			for (const entry of entries) {
				if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
					const index = Number((entry.target as HTMLElement).dataset.index);
					if (!Number.isNaN(index)) {
						onChangeIndex(index);
					}
				}
			}
		},
		[onChangeIndex],
	);

	useEffect(() => {
		const container = scrollRef.current;
		if (!container) return;

		observerRef.current = new IntersectionObserver(handleIntersection, {
			root: container,
			threshold: 0.5,
		});

		const slides = container.querySelectorAll('[data-index]');
		for (const slide of slides) {
			observerRef.current?.observe(slide);
		}

		return () => observerRef.current?.disconnect();
	}, [handleIntersection]);

	return (
		<div>
			{/* Swipeable image container */}
			<div
				ref={scrollRef}
				className="flex w-full snap-x snap-mandatory overflow-x-scroll bg-surface-secondary"
				style={{
					scrollbarWidth: 'none',
					WebkitOverflowScrolling: 'touch',
				}}
			>
				{/* Fix each slide to the viewport width; intrinsic image sizes must not widen the snap area. */}
				{images.map((image, index) => (
					<div
						key={image.id}
						data-index={index}
						className="flex h-65 w-full min-w-0 flex-none snap-center items-center justify-center"
					>
						<img
							src={image.src}
							alt={`${alt} ${index + 1} / ${images.length}`}
							className="h-full w-full object-contain"
							loading={index === 0 ? 'eager' : 'lazy'}
							onError={(e) => {
								e.currentTarget.src = PLACEHOLDER_IMAGE;
							}}
						/>
					</div>
				))}
			</div>

			{/* Dot pagination */}
			{images.length > 1 && (
				<div className="flex items-center justify-center gap-1.5 py-3">
					{images.map((image, index) => (
						<button
							key={image.id}
							type="button"
							aria-label={`${copy.view} ${index + 1}`}
							aria-pressed={index === activeIndex}
							className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2"
							onClick={() => {
								const container = scrollRef.current;
								container?.scrollTo({
									left: container.clientWidth * index,
									behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
								});
							}}
						>
							<span
								aria-hidden="true"
								className={`h-2 w-2 rounded-full ${index === activeIndex ? 'bg-info' : 'bg-surface-tertiary'}`}
							/>
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/* ─── Icons ────────────────────────────────────────────────────────── */

function ChevronLeftIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
			<path
				d="M12.5 15L7.5 10L12.5 5"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function ChevronRightIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
			<path
				d="M7.5 15L12.5 10L7.5 5"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function imageCopy(locale: string) {
	return locale.startsWith('pt')
		? {
				previous: 'Imagem anterior',
				next: 'Próxima imagem',
				view: 'Ver imagem',
			}
		: locale.startsWith('es')
			? {
					previous: 'Imagen anterior',
					next: 'Imagen siguiente',
					view: 'Ver imagen',
				}
			: { previous: 'Previous image', next: 'Next image', view: 'View image' };
}
