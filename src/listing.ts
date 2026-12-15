import { paginateListObjectsV2, S3Client } from '@aws-sdk/client-s3';
import { DOMParser, Node } from '@xmldom/xmldom';

// Wrangler selects the SDK's browser XML reader. Workers have neither DOM global.
Object.assign(globalThis, { DOMParser, Node });

export interface Env {
	S3_ACCESS_KEY: string;
	S3_SECRET_KEY: string;
	S3_BUCKET: string;
	S3_ENDPOINT: string;
	S3_REGION: string;
	CDN: string;
}

export interface Listing {
	prefix: string;
	folders: string[];
	files: { key: string; size?: number; url: string }[];
}

export async function listFolder(env: Env, prefix: string): Promise<Listing> {
	if (!env.S3_ACCESS_KEY || !env.S3_SECRET_KEY) throw new Error('Missing S3 credentials');
	const client = new S3Client({
		credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
		endpoint: env.S3_ENDPOINT,
		region: env.S3_REGION
	});
	const listing: Listing = { prefix, folders: [], files: [] };
	const pages = paginateListObjectsV2(
		{ client },
		{ Bucket: env.S3_BUCKET, Prefix: prefix, Delimiter: '/' }
	);
	for await (const { CommonPrefixes, Contents } of pages) {
		for (const { Prefix } of CommonPrefixes ?? []) {
			if (Prefix === undefined) throw new Error('Missing S3 folder prefix');
			listing.folders.push(Prefix);
		}
		for (const { Key, Size } of Contents ?? []) {
			if (Key === undefined) throw new Error('Missing S3 object key');
			// S3 can include a zero-byte marker for the directory itself.
			if (Key === prefix && Key.endsWith('/')) continue;
			const path = Key.split('/').map(encodeURIComponent).join('/');
			listing.files.push({ key: Key, size: Size, url: `${env.CDN}/${path}` });
		}
	}
	return listing;
}
