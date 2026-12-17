import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ params }) => {
	const doc = params.document;
	if (doc !== 'privacy' && doc !== 'terms' && doc !== 'imprint') error(404, 'Page not found');
	return { doc };
};
