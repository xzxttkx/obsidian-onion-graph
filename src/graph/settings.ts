export interface GraphSettings {
	showArrows: boolean;
	textOpacity: number;
	nodeScale: number;
	lineScale: number;
	centerStrength: number;
	repelStrength: number;
	linkStrength: number;
	linkDistance: number;
}

export const DEFAULT_SETTINGS: GraphSettings = {
	showArrows: false,
	textOpacity: 1,
	nodeScale: 1,
	lineScale: 1,
	centerStrength: 0.05,
	repelStrength: 120,
	linkStrength: 1,
	linkDistance: 50,
};
