import { describe, expect, it } from 'vitest';
import { bar, fit, place } from './geometry.js';

describe('Desktop layout', () => {
	it('preserves the preferred content ratio independently of the title bar', () => {
		const room = { width: 900, height: 650 };
		const hint = { width: 420, height: 560 };
		expect(fit(room, hint)).toEqual({ width: 420, height: 560 + bar });
		const resized = fit(room, hint, { width: 850, height: 210 });
		expect(resized.height).toBe(room.height);
		expect(resized.width / (resized.height - bar)).toBeCloseTo(0.75);
	});

	it('shrinks unsized windows into the workspace and keeps controls reachable for extreme hints', () => {
		const room = { width: 800, height: 420 };
		expect(fit(room, undefined, { width: 1200, height: 900 })).toEqual(room);
		expect(fit(room, { width: 1, height: 16000 }).width).toBeGreaterThanOrEqual(180);
		expect(fit(room, { width: 16000, height: 1 }).height).toBeLessThanOrEqual(room.height);
	});

	it('fills gaps without moving saved icons or hiding collisions on smaller screens', () => {
		const ids = ['store', 'a', 'b', 'c', 'new'];
		const saved = { store: 4, a: 2, b: 2, c: 500 };
		expect(place(ids, saved, 5)).toEqual({ store: 4, a: 2, b: 0, c: 1, new: 3 });
	});
});
