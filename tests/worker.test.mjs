import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';

// Exercise the adapter and its generated manifest, which vite preview bypasses.
const env = { S3_REGION: 'test', S3_BUCKET: 'test', CDN: 'https://cdn.test' };
registerHooks({
	resolve(specifier, context, next) {
		if (specifier !== 'cloudflare:workers') return next(specifier, context);
		return {
			shortCircuit: true,
			url: 'data:text/javascript,export const env=' + JSON.stringify(env)
		};
	}
});
globalThis.caches = { default: { async match() {}, async put() {} } };
const { default: worker } = await import('../.svelte-kit/cloudflare/_worker.js');

function request(path) {
	return worker.fetch(
		new Request('https://example.test' + path),
		{ ASSETS: { fetch: async () => new Response('static asset') } },
		{ waitUntil() {} }
	);
}

test('missing paths reach the 404 hook and static assets still work without S3', async (t) => {
	const send = t.mock.method(S3Client.prototype, 'send', async () => ({}));
	for (const path of ['/sitemap.xml', '/missing/', '/missing.png']) {
		const response = await request(path);
		assert.equal(response.status, 404);
		assert.equal(await response.text(), 'Not Found');
	}
	assert.equal(await (await request('/robots.txt')).text(), 'static asset');
	assert.equal(send.mock.callCount(), 0);
});

test('empty listings render successfully at the root and for a one-character prefix', async (t) => {
	t.mock.method(S3Client.prototype, 'send', async () => ({}));
	for (const path of ['/', '/?prefix=x']) {
		const response = await request(path);
		assert.equal(response.status, 200);
		assert.match(await response.text(), /<title>Left4Craft Downloads<\/title>/);
	}
});

test('folder links round-trip percent signs and pagination retains the prefix', async (t) => {
	const prefix = '100% literal %2F/';
	const calls = [];
	t.mock.method(S3Client.prototype, 'send', async ({ input }) => {
		calls.push([input.Prefix, input.ContinuationToken]);
		if (!input.Prefix) return { CommonPrefixes: [{ Prefix: prefix }] };
		if (!input.ContinuationToken) return { IsTruncated: true, NextContinuationToken: 'next' };
		return { Contents: [{ Key: prefix + 'world.zip', Size: 123 }] };
	});
	const path = '/?prefix=' + encodeURIComponent(prefix);
	assert.ok((await (await request('/')).text()).includes(path));
	const listing = await request(path);
	assert.equal(listing.status, 200);
	assert.ok((await listing.text()).includes('https://cdn.test/' + encodeURI(prefix) + 'world.zip'));
	assert.deepEqual(calls, [
		['', undefined],
		[prefix, undefined],
		[prefix, 'next']
	]);
});

test('upstream failures still return a server error', async (t) => {
	t.mock.method(console, 'error', () => {});
	t.mock.method(S3Client.prototype, 'send', async () => {
		throw new Error('Storage unavailable');
	});
	assert.equal((await request('/')).status, 500);
});
