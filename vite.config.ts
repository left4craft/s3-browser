import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	publicDir: 'static',
	build: {
		manifest: true,
		rollupOptions: { input: 'src/client.tsx' }
	},
	plugins: [
		tailwindcss(),
		{
			name: 'left4craft-icons',
			generateBundle() {
				for (const fileName of ['downloads.png', 'favicon.ico']) {
					const url = import.meta.resolve(`@left4craft/ui/assets/${fileName}`);
					this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(url)) });
				}
			}
		}
	]
});
