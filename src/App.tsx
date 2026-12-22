import {
	Breadcrumbs,
	type ColorTheme,
	DataTable,
	Feedback,
	PageHero,
	Panel,
	SearchField,
	SiteFooter,
	SiteHeader,
	ThemeToggle
} from '@left4craft/ui';
import { records } from '@left4craft/ui/scenes/records';
import {
	ArrowUp,
	ArrowUpRight,
	BookOpen,
	ChevronRight,
	Download,
	File,
	FileArchive,
	Folder
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Listing } from './listing';

const links = [
	{ label: 'Website', href: 'https://www.left4craft.com/' },
	{ label: 'Wiki', href: 'https://wiki.left4craft.com/' },
	{ label: 'Status', href: 'https://status.left4craft.com/' }
];

function folderUrl(prefix: string) {
	return prefix ? `/?prefix=${encodeURIComponent(prefix)}` : '/';
}

function breadcrumbs(prefix: string) {
	const parts = prefix ? prefix.replace(/\/$/, '').split('/') : [];
	return [
		{ label: 'All files', href: '/' },
		...parts.map((label, i) => ({
			label,
			href: folderUrl(i === parts.length - 1 ? prefix : `${parts.slice(0, i + 1).join('/')}/`)
		}))
	];
}

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function fileSize(bytes?: number) {
	if (bytes === undefined) return '—';
	const units = ['B', 'kB', 'MB', 'GB', 'TB'];
	let unit = 0;
	while (bytes >= 1000 && unit < units.length - 1) {
		bytes /= 1000;
		unit++;
	}
	return `${number.format(bytes)} ${units[unit]}`;
}

function Directory({ listing }: { listing: Listing }) {
	const [query, setQuery] = useState('');
	const { prefix } = listing;
	const path = breadcrumbs(prefix);
	const parent = path.at(-2);
	const search = query.trim().toLowerCase();
	const name = (key: string) => key.slice(prefix.length) || key;
	const matches = (key: string) => name(key).toLowerCase().includes(search);
	const folders = listing.folders.filter(matches);
	const files = listing.files.filter(({ key }) => matches(key));
	const empty = !folders.length && !files.length;
	const summary = `${number.format(folders.length)} ${folders.length === 1 ? 'folder' : 'folders'} · ${number.format(files.length)} ${files.length === 1 ? 'file' : 'files'}`;

	return (
		<Panel className="grid min-w-0 gap-5" aria-label="File browser">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div className="grid min-w-0 gap-1">
					<Breadcrumbs links={path} />
					<div aria-live="polite" className="text-sm text-muted">
						{summary}
					</div>
				</div>
				<div className="shrink-0 sm:w-72">
					<SearchField
						label="Search this folder"
						placeholder="Search this folder"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
					/>
				</div>
			</div>
			{(parent || !empty) && (
				<DataTable caption="Folders and files" className="table-fixed">
					<thead>
						<tr>
							<th scope="col">Name</th>
							<th scope="col" className="w-24 text-right sm:w-36">
								Size
							</th>
						</tr>
					</thead>
					<tbody>
						{parent && (
							<tr>
								<td colSpan={2}>
									<a className="entry flex items-center gap-3" href={parent.href}>
										<ArrowUp size={18} aria-hidden /> Parent folder
									</a>
								</td>
							</tr>
						)}
						{folders.map((folder) => (
							<tr key={folder}>
								<td colSpan={2}>
									<a className="entry flex items-center gap-3 font-bold" href={folderUrl(folder)}>
										<Folder className="shrink-0 fill-ember/20 text-ember" size={20} aria-hidden />
										<span className="wrap-anywhere">{name(folder)}</span>
										<ChevronRight className="ml-auto shrink-0 text-muted" size={18} aria-hidden />
									</a>
								</td>
							</tr>
						))}
						{files.map(({ key, size, url }) => {
							const Icon = /\.zip$/i.test(key) ? FileArchive : File;
							return (
								<tr key={key}>
									<td>
										<a
											className="entry flex items-center gap-2 font-semibold sm:gap-3"
											href={url}
											rel="external"
										>
											<Icon className="hidden shrink-0 text-muted sm:block" size={20} aria-hidden />
											<span className="wrap-anywhere">{name(key)}</span>
											<Download className="shrink-0 text-ember" size={16} aria-hidden />
										</a>
									</td>
									<td className="text-right text-muted">{fileSize(size)}</td>
								</tr>
							);
						})}
					</tbody>
				</DataTable>
			)}
			{empty && (
				<Feedback
					state="empty"
					title={search ? 'No matching files or folders' : 'This folder is empty'}
				/>
			)}
		</Panel>
	);
}

export function App({ listing }: { listing: Listing | null }) {
	const [theme, setTheme] = useState<ColorTheme>('dark');
	useEffect(() => {
		if (document.documentElement.dataset.theme === 'light') setTheme('light');
	}, []);
	function changeTheme(next: ColorTheme) {
		setTheme(next);
		document.documentElement.dataset.theme = next;
		try {
			localStorage.setItem('theme', next);
		} catch {
			// The theme still applies when storage is unavailable.
		}
	}
	return (
		<div className="flex min-h-screen flex-col">
			<SiteHeader
				brand={
					<>
						<img src="/downloads.png" alt="" width="39" height="39" />
						Left4Craft <span className="text-ember">Downloads</span>
					</>
				}
				links={links}
				actions={<ThemeToggle theme={theme} onChange={changeTheme} />}
			/>
			<main className="mx-auto flex w-[92%] max-w-[1160px] flex-1 flex-col gap-6 pt-5 pb-12 md:pt-9">
				<PageHero title="World archives" scene={records}>
					<p>Download past Left4Craft worlds or browse individual files.</p>
					<a
						className="inline-flex items-center gap-2 font-bold hover:underline"
						href="https://wiki.left4craft.com/old-worlds/"
					>
						<BookOpen size={18} aria-hidden /> Old worlds guide{' '}
						<ArrowUpRight size={16} aria-hidden />
					</a>
				</PageHero>
				{listing ? (
					<Directory listing={listing} />
				) : (
					<Panel>
						<Feedback
							state="error"
							title="Couldn’t load this folder"
							retry={() => window.location.reload()}
						>
							<p>Downloads are temporarily unavailable.</p>
						</Feedback>
					</Panel>
				)}
			</main>
			<SiteFooter links={links}>Left4Craft Downloads</SiteFooter>
		</div>
	);
}
