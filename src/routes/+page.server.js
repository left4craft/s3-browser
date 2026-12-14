import { env } from '$env/dynamic/private';
import * as xmldom from '@xmldom/xmldom';
import { paginateListObjectsV2, S3Client } from '@aws-sdk/client-s3';

Object.assign(globalThis, xmldom);

const s3 = new S3Client({
	credentials: async () => {
		if (!env.S3_ACCESS_KEY || !env.S3_SECRET_KEY) throw new Error('Missing S3 credentials');
		return { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY };
	},
	endpoint: env.S3_ENDPOINT,
	region: env.S3_REGION
});

/** @param {import('./$types').PageServerLoadEvent} event */
export async function load({ url, setHeaders }) {
	// URLSearchParams already decodes the query, including literal percent signs.
	let prefix = url.searchParams.get('prefix') || '';
	if (prefix === '/') prefix = '';

	const folders = [];
	const objects = [];
	if (prefix) {
		let up = prefix.split('/').slice(0, -2).join('/');
		if (up) up += '/';
		folders.push({ name: '..', path: '', url: `/?prefix=${encodeURIComponent(up)}` });
	}

	const pages = paginateListObjectsV2(
		{ client: s3 },
		{ Bucket: env.S3_BUCKET, Prefix: prefix, Delimiter: '/' }
	);
	for await (const { CommonPrefixes, Contents } of pages) {
		for (const { Prefix } of CommonPrefixes ?? []) {
			if (Prefix === undefined) throw new Error('Missing S3 folder prefix');
			folders.push({
				name: Prefix.slice(prefix.length),
				path: Prefix,
				url: `/?prefix=${encodeURIComponent(Prefix)}`
			});
		}
		for (const { Key, LastModified, Size } of Contents ?? []) {
			if (Key === undefined) throw new Error('Missing S3 object key');
			objects.push({
				name: Key.slice(prefix.length),
				lastModified: LastModified,
				size: Size,
				path: Key,
				url: encodeURI(`${env.CDN}/${Key}`)
			});
		}
	}

	setHeaders({
		'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400'
	});

	return { prefix, folders, objects };
}
