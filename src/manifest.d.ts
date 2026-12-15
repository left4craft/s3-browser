// Vite writes this file before Wrangler bundles the Worker.
declare module '*/.vite/manifest.json' {
	const manifest: Record<string, { file: string; css: string[] }>;
	export default manifest;
}
