import * as v from 'valibot';
import { CID } from '../site.js';
const picture = v.object({
	src: v.pipe(v.string(), v.maxLength(1024)),
	sizes: v.optional(v.pipe(v.string(), v.maxLength(16))),
	purpose: v.optional(v.pipe(v.string(), v.maxLength(40))),
	label: v.optional(v.pipe(v.string(), v.maxLength(1000)))
});
const size = v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(16384)));
const blobRef = v.object({
	$type: v.literal('blob'),
	ref: v.object({ $link: v.pipe(v.string(), v.regex(CID)) }),
	mimeType: v.pipe(v.string(), v.maxLength(255)),
	size: v.pipe(v.number(), v.integer(), v.minValue(0))
});

export const manifestInput = v.object({
	// buildManifest validates the complete map without stripping sibling properties.
	protocols: v.optional(v.unknown()),
	name: v.pipe(v.string(), v.maxLength(1000)),
	short_name: v.optional(v.pipe(v.string(), v.maxLength(400))),
	description: v.optional(v.pipe(v.string(), v.maxLength(3000))),
	categories: v.optional(v.pipe(v.array(v.pipe(v.string(), v.maxLength(64))), v.maxLength(8))),
	icons: v.optional(v.pipe(v.array(picture), v.maxLength(8))),
	screenshots: v.optional(v.pipe(v.array(picture), v.maxLength(8))),
	sizing: v.optional(
		v.object({
			width: size,
			height: size,
			minWidth: size,
			minHeight: size,
			maxWidth: size,
			maxHeight: size
		})
	),
	background_color: v.optional(v.pipe(v.string(), v.maxLength(16))),
	theme_color: v.optional(v.pipe(v.string(), v.maxLength(16))),
	resources: v.record(
		v.pipe(v.string(), v.maxLength(1024)),
		v.object({ src: blobRef, 'content-type': v.pipe(v.string(), v.maxLength(127)) })
	)
});
