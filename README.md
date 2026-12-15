# Left4Craft Downloads

The Cloudflare Worker renders the archive at [left4craft.download](https://left4craft.download/) with React 19. It lists a single S3 prefix at a time, follows continuation tokens, and links directly to the download CDN. Folder navigation and downloads work without JavaScript. React adds search within the current folder, the mobile menu, the animated header and the theme switcher.

## Local development

Use Node 24 and Bun. Install from the lockfile with `bun install --frozen-lockfile`.

Copy `.env.example` to `.dev.vars` and fill in the two S3 credentials for local browsing. The bucket, region, endpoint and CDN are configured under `vars` in `wrangler.jsonc`. Start the local Worker with `bun run dev`. Credentials stay on the Worker.

## Checks

Run these without S3 credentials.

```sh
bun run lint
bun run check
bun run test
```

The test script runs a Wrangler dry run and loads the resulting Worker and static assets in Miniflare. It replaces outbound S3 requests with local XML fixtures. Use `bun run test` to run the package script through Node's test runner.

## Build and design

Wrangler runs `npm run build` before bundling the Worker. Vite compiles Tailwind CSS 4 and the browser entry into `dist/`. The Worker uses Vite's manifest for the hashed stylesheet and script URLs. Cloudflare serves matching assets directly. The Worker handles `/` and returns 404 for unknown paths.

The [Ember Pixel design system](https://github.com/left4craft/design) is pinned to a Git revision in `package.json`. The theme, fonts, icons, archive scene and React components come from `@left4craft/ui`. To update the design system, change the revision, run `bun install` and commit the updated lockfile alongside the manifest.
