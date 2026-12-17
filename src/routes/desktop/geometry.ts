import type { Sizing } from '#lib/tile.js';

export const menuHeight = 32;
export const bar = 38;
export const dock = 80;
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export const clamp = (n: number, max: number, min = 0) => Math.min(max, Math.max(min, n));

// The manifest sizes the content, never the title bar. The viewport wins over impossible hints.
export function fit(room: Size, preferred?: Sizing, requested?: Size) {
	const ratio =
		preferred?.width && preferred.height ? preferred.width / preferred.height : undefined;
	const maxHeight = room.height - bar;
	let width = clamp(requested?.width ?? preferred?.width ?? 672, room.width, 320);
	let height = clamp(requested?.height ?? preferred?.height ?? 540, maxHeight, 200);
	if (ratio) {
		width = clamp(width, Math.min(room.width, maxHeight * ratio), Math.max(320, 200 * ratio));
		height = width / ratio;
		// Extremely narrow/wide records must not hide window controls or the drag area.
		width = Math.max(width, 180);
		height = Math.max(height, 100);
	}
	return { width, height: height + bar };
}

// Keep user-placed icons where possible. New apps fill gaps, never overlap saved positions.
export function place(ids: string[], saved: Record<string, number>, slots: number) {
	const occupied = new Set<number>();
	const result: Record<string, number> = {};
	for (const id of ids) {
		const slot = saved[id];
		if (Number.isInteger(slot) && slot >= 0 && slot < slots && !occupied.has(slot)) {
			occupied.add(slot);
			result[id] = slot;
		}
	}
	let next = 0;
	for (const id of ids) {
		if (result[id] !== undefined) continue;
		while (occupied.has(next)) next++;
		result[id] = next++;
	}
	return result;
}
