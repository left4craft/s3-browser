import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Miniflare } from 'miniflare';

const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));

// Run the actual Wrangler bundle with local assets. Only the S3 endpoint is simulated.
function setup(t, respond = () => '') {
	const calls = [];
	const worker = new Miniflare({
		cf: false,
		workers: [
			{
				config: {
					name: config.name,
					manifest: {
						mainModule: 'worker.js',
						modules: {
							'worker.js': {
								type: 'esm',
								contents: readFileSync('.wrangler/test/worker.js', 'utf8')
							}
						}
					},
					compatibilityDate: config.compatibility_date,
					compatibilityFlags: config.compatibility_flags,
					assets: { ...config.assets, hasUserWorker: true },
					env: {
						S3_ACCESS_KEY: { type: 'text', value: 'test-key' },
						S3_SECRET_KEY: { type: 'text', value: 'test-secret' },
						S3_REGION: { type: 'text', value: 'us-west-000' },
						S3_ENDPOINT: { type: 'text', value: 'https://s3.test' },
						S3_BUCKET: { type: 'text', value: 'test-bucket' },
						CDN: { type: 'text', value: 'https://cdn.test' }
					}
				},
				dev: {
					outboundService: {
						type: 'fetcher',
						handler(request) {
							const params = new URL(request.url).searchParams;
							const prefix = params.get('prefix');
							const token = params.get('continuation-token');
							calls.push([prefix, token]);
							const body = respond(prefix, token);
							if (body instanceof Response) return body;
							return new Response(`<ListBucketResult>${body}</ListBucketResult>`, {
								headers: { 'Content-Type': 'application/xml' }
							});
						}
					}
				}
			}
		]
	});
	t.after(() => worker.dispose());
	return {
		calls,
		request: (path, init) => worker.dispatchFetch(`https://example.test${path}`, init)
	};
}

test('missing paths, unsupported requests and static files never call S3', async (t) => {
	const { request, calls } = setup(t);
	for (const path of ['/sitemap.xml', '/missing/', '/missing.png', '/.vite/manifest.json']) {
		const response = await request(path);
		assert.equal(response.status, 404);
		assert.equal(await response.text(), 'Not Found');
	}
	assert.equal((await request('/', { method: 'POST' })).status, 405);
	for (const path of ['/robots.txt', '/favicon.ico', '/downloads.png']) {
		assert.equal((await request(path)).status, 200, path);
	}
	assert.deepEqual(calls, []);
});

test('empty listings render at the root and for a one-character prefix', async (t) => {
	const { request } = setup(t);
	for (const path of ['/', '/?prefix=x', '/?prefix=%2F']) {
		const response = await request(path);
		assert.equal(response.status, 200);
		assert.match(response.headers.get('Cache-Control'), /max-age=300/);
		const html = await response.text();
		assert.match(html, /<title>Left4Craft Downloads<\/title>/);
		assert.match(html, /This folder is empty/);
		assert.equal(html.includes('Parent folder'), path === '/?prefix=x');
		for (const [, asset] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
			assert.equal((await request(asset)).status, 200, asset);
		}
	}
	const head = await request('/', { method: 'HEAD' });
	assert.equal(head.status, 200);
	assert.equal(await head.text(), '');
});

test('folder links preserve percent signs, pagination and reserved characters in CDN keys', async (t) => {
	const folder = '100% literal %2F/';
	const { calls, request } = setup(t, (prefix, token) => {
		if (!prefix) return `<CommonPrefixes><Prefix>${folder}</Prefix></CommonPrefixes>`;
		if (!token)
			return `<Contents><Key>${folder}</Key><Size>0</Size></Contents>
			<IsTruncated>true</IsTruncated><NextContinuationToken>next</NextContinuationToken>`;
		return `<Contents><Key>${folder}world #1?.zip</Key><Size>123000</Size></Contents>`;
	});
	const path = `/?prefix=${encodeURIComponent(folder)}`;
	assert.ok((await (await request('/')).text()).includes(`href="${path}"`));
	const listing = await request(path);
	assert.equal(listing.status, 200);
	const html = await listing.text();
	assert.ok(html.includes(`href="https://cdn.test/${encodeURI(folder)}world%20%231%3F.zip"`));
	assert.match(html, /0 folders · 1 file/);
	assert.match(html, /123 kB/);
	assert.deepEqual(calls, [
		['', null],
		[folder, null],
		[folder, 'next']
	]);
});

test('nested prefixes are escaped in server markup and hydration data', async (t) => {
	const { request } = setup(t);
	const prefix = 'world/</script><script>alert(1)</script>/';
	const html = await (await request(`/?prefix=${encodeURIComponent(prefix)}`)).text();
	assert.match(html, /href="\/\?prefix=world%2F"/);
	assert.ok(!html.includes('<script>alert(1)'));
	const [, json] = html.match(/id="listing">(.+?)<\/script>/);
	assert.equal(JSON.parse(json).prefix, prefix);
	assert.ok(!html.includes('test-secret'));
});

test('upstream failures return an uncached server error and allow recovery', async (t) => {
	let failing = true;
	const { request } = setup(t, () =>
		failing ? new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 }) : ''
	);
	const response = await request('/');
	assert.equal(response.status, 500);
	assert.equal(response.headers.get('Cache-Control'), 'no-store');
	assert.match(await response.text(), /Try again/);
	failing = false;
	assert.equal((await request('/')).status, 200);
});
