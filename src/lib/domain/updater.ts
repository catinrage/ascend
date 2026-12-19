export const GITHUB_RELEASE_REPO = 'catinrage/ascend';
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_RELEASE_REPO}/releases/latest`;

export interface ParsedSemver {
	major: number;
	minor: number;
	patch: number;
}

export interface ReleaseNoteItem {
	scope: string | null;
	text: string;
}

export interface ReleaseNoteSection {
	title: string;
	items: ReleaseNoteItem[];
}

export interface ReleaseUpdate {
	version: string;
	tag: string;
	name: string;
	publishedAt: string;
	htmlUrl: string;
	apkUrl: string;
	apkName: string;
	apkSizeBytes: number;
	sha256: string | null;
	rawNotes: string;
	sections: ReleaseNoteSection[];
}

export function parseSemver(raw: string): ParsedSemver | null {
	const cleaned = raw.trim().replace(/^v/i, '');
	const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3])
	};
}

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
	const pa = parseSemver(a);
	const pb = parseSemver(b);
	if (!pa || !pb) return 0;
	if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
	if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
	if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
	return 0;
}

export function isNewerVersion(currentVersion: string, candidateVersion: string): boolean {
	if (!parseSemver(currentVersion) || !parseSemver(candidateVersion)) return false;
	return compareSemver(candidateVersion, currentVersion) > 0;
}

function cleanBulletLine(raw: string): ReleaseNoteItem | null {
	let text = raw
		.trim()
		.replace(/^[-*+]\s+/, '')
		// Strip trailing commit hash links like ([751e896](https://.../commit/...))
		.replace(/\s*\(\[[0-9a-f]{7,40}\]\(https?:\/\/[^)]+\)\)\s*$/i, '')
		// Replace markdown links [label](url) with plain label
		.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
		.trim();

	if (!text) return null;

	const scopeMatch = text.match(/^\*\*([^*:]+):\*\*\s*(.+)$/);
	if (scopeMatch) {
		return {
			scope: scopeMatch[1].trim(),
			text: scopeMatch[2].replace(/\*\*/g, '').trim()
		};
	}

	text = text.replace(/\*\*/g, '').trim();
	return text ? { scope: null, text } : null;
}

export function parseReleaseNotesMarkdown(markdown: string): ReleaseNoteSection[] {
	const sections: ReleaseNoteSection[] = [];
	let current: ReleaseNoteSection | null = null;

	for (const rawLine of markdown.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		if (/^\*\*Full Changelog\*\*:/i.test(line)) continue;

		const headingMatch = line.match(/^#{2,4}\s+(.+)$/);
		if (headingMatch) {
			const title = headingMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
			current = { title, items: [] };
			sections.push(current);
			continue;
		}

		if (/^[-*+]\s+/.test(line)) {
			const item = cleanBulletLine(line);
			if (!item) continue;
			if (!current) {
				current = { title: "What's new", items: [] };
				sections.push(current);
			}
			current.items.push(item);
			continue;
		}

		if (!current) {
			current = { title: "What's new", items: [] };
			sections.push(current);
		}
		const plain = cleanBulletLine(line);
		if (plain) current.items.push(plain);
	}

	return sections.filter((section) => section.items.length > 0);
}

function extractSha256Digest(digest: unknown): string | null {
	if (typeof digest !== 'string') return null;
	const match = digest.trim().match(/^sha256:([0-9a-f]{64})$/i);
	return match ? match[1].toLowerCase() : null;
}

export function parseGitHubRelease(payload: unknown): ReleaseUpdate | null {
	if (!payload || typeof payload !== 'object') return null;
	const record = payload as Record<string, unknown>;
	if (record.draft === true || record.prerelease === true) return null;

	const tagName = typeof record.tag_name === 'string' ? record.tag_name.trim() : '';
	if (!parseSemver(tagName)) return null;
	const version = tagName.replace(/^v/i, '');

	const assets = Array.isArray(record.assets) ? (record.assets as Record<string, unknown>[]) : [];
	const apkAssets = assets.filter((asset) => {
		const name = typeof asset.name === 'string' ? asset.name.toLowerCase() : '';
		const url = typeof asset.browser_download_url === 'string' ? asset.browser_download_url : '';
		return name.endsWith('.apk') && url.startsWith('https://');
	});
	if (apkAssets.length === 0) return null;

	const chosenApk =
		apkAssets.find(
			(asset) => typeof asset.name === 'string' && asset.name.toLowerCase() === 'ascend.apk'
		) ?? apkAssets[0];

	const rawNotes = typeof record.body === 'string' ? record.body.trim() : '';
	const sections = parseReleaseNotesMarkdown(rawNotes);

	return {
		version,
		tag: `v${version}`,
		name:
			typeof record.name === 'string' && record.name.trim()
				? record.name.trim()
				: `Ascend v${version}`,
		publishedAt: typeof record.published_at === 'string' ? record.published_at : '',
		htmlUrl:
			typeof record.html_url === 'string' && record.html_url.startsWith('https://')
				? record.html_url
				: `https://github.com/${GITHUB_RELEASE_REPO}/releases/tag/v${version}`,
		apkUrl: String(chosenApk.browser_download_url),
		apkName: String(chosenApk.name),
		apkSizeBytes: typeof chosenApk.size === 'number' && chosenApk.size > 0 ? chosenApk.size : 0,
		sha256: extractSha256Digest(chosenApk.digest),
		rawNotes,
		sections:
			sections.length > 0
				? sections
				: [{ title: "What's new", items: [{ scope: null, text: `Release v${version}.` }] }]
	};
}
