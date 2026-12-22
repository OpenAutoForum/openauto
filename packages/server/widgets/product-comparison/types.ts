import type React from 'react';
import type {
	ComparisonCategory,
	ComparisonCategoryType,
	ComparisonVehicle,
} from '@openautoforum/standards/comparison';

// Maps focusCategory slug to catalog feature name substrings to look for (first match wins).
export const FOCUS_FEATURE_HINTS: Record<ComparisonCategoryType, string[]> = {
	general: [],
	engine: ['Engine', 'Horsepower', 'Displacement', 'Fuel type', 'Torque'],
	fuelEconomy: ['Combined Fuel Economy', 'City Fuel Economy', 'Highway Fuel Economy', 'Vehicle range', 'Tank capacity'],
	dimensions: ['Overall length', 'Overall width', 'Cargo'],
	safety: ['Stability control', 'Blind spot', 'Crash'],
	comfort: ['Climate control zones', 'Adaptive cruise', 'Parking brake'],
	transmission: ['Drive', 'Transmission Type', 'Transmission Speeds', 'Description'],
	infotainment: ['Navigation', 'Wireless charging', 'Bluetooth', 'Speakers'],
	exterior: ['Front wheels', 'Front tires', 'Rear wheels', 'Rear tires'],
	interior: ['Seating capacity', 'Seat main upholstery', 'Sunroof'],
	hybrid: ['Battery type', 'Plug-in', 'High power charger'],
	suspension: ['Type (front', 'Spring type', 'Stabilizer'],
	pricing: ['MSRP', 'Invoice', 'Delivery'],
	warranty: ['Powertrain warranty', 'Whole vehicle warranty', 'Roadside', 'No cost maintenance'],
};

export const CATEGORY_LABELS: Record<ComparisonCategoryType, string> = {
	general: 'General',
	engine: 'Engine',
	fuelEconomy: 'Fuel Economy',
	dimensions: 'Dimensions',
	safety: 'Safety',
	comfort: 'Comfort',
	transmission: 'Transmission',
	infotainment: 'Infotainment',
	exterior: 'Exterior',
	interior: 'Interior',
	hybrid: 'Hybrid / EV',
	suspension: 'Suspension',
	pricing: 'Pricing',
	warranty: 'Warranty',
};

export interface VehicleCardProps {
	vehicle: ComparisonVehicle;
	categories: ComparisonCategory[];
	focusCategories: ComparisonCategoryType[];
	className?: string;
	style?: React.CSSProperties;
}
