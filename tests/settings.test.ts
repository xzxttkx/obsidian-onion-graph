import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/graph/settings';

describe('GraphSettings defaults', () => {
	it('matches the current force and appearance defaults', () => {
		expect(DEFAULT_SETTINGS).toEqual({
			showArrows: false,
			textOpacity: 1,
			nodeScale: 1,
			lineScale: 1,
			centerStrength: 0.05,
			repelStrength: 120,
			linkStrength: 1,
			linkDistance: 50,
		});
	});
});
