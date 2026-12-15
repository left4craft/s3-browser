import { renderToString } from 'react-dom/server';
import manifest from '../dist/.vite/manifest.json';
import { App } from './App';
import { type Env, type Listing, listFolder } from './listing';

const client = manifest['src/client.tsx'];

function page(listing: Listing | null) {
	// Neither query parameters nor object keys may close the JSON script element.
	const data = JSON.stringify(listing).replaceAll('<', '\\u003c');
	const markup = renderToString(<App listing={listing} />);
	return `<!doctype html>
<html lang="en" class="l4c-theme" data-theme="dark">
	<head>
		<meta charset="utf-8">
		<meta name="viewport" content="width=device-width, initial-scale=1">
		<title>Left4Craft Downloads</title>
		<meta name="description" content="Browse and download archived Minecraft worlds from Left4Craft.">
		<link rel="canonical" href="https://left4craft.download/">
		<link rel="icon" href="/favicon.ico">
		<script>try { if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light' } catch {}</script>
		${client.css.map((file) => `<link rel="stylesheet" href="/${file}">`).join('')}
	</head>
	<body>
		<div id="root">${markup}</div>
		<script type="application/json" id="listing">${data}</script>
		<script type="module" src="/${client.file}"></script>
	</body>
</html>`;
}

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		// Cloudflare serves static files first. Only the root is a listing.
		if (url.pathname !== '/') return new Response('Not Found', { status: 404 });
		const head = request.method === 'HEAD';
		if (!head && request.method !== 'GET') {
			return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
		}

		const cache = await caches.open('listings');
		const key = new Request(request.url);
		if (!request.headers.get('cache-control')?.includes('no-cache')) {
			const hit = await cache.match(key);
			if (hit) return head ? new Response(null, hit) : hit;
		}

		// URLSearchParams already decodes literal percent signs.
		const prefix = url.searchParams.get('prefix') ?? '';
		let listing: Listing | null = null;
		try {
			listing = await listFolder(env, prefix === '/' ? '' : prefix);
		} catch (error) {
			console.error('Could not list downloads', error);
		}
		const response = new Response(head ? null : page(listing), {
			status: listing ? 200 : 500,
			headers: {
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': listing ? 'public, max-age=300, stale-while-revalidate=86400' : 'no-store'
			}
		});
		if (!head && listing) ctx.waitUntil(cache.put(key, response.clone()));
		return response;
	}
} satisfies ExportedHandler<Env>;
