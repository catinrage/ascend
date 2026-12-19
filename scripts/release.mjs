import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BUMP_RANK = { none: 0, patch: 1, minor: 2, major: 3 };

export function parseSemver(raw) {
	const cleaned = String(raw ?? '')
		.trim()
		.replace(/^v/i, '');
	const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3])
	};
}

export function compareSemver(a, b) {
	const pa = parseSemver(a);
	const pb = parseSemver(b);
	if (!pa || !pb) throw new Error(`Invalid SemVer comparison: "${a}" vs "${b}"`);
	if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
	if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
	if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
	return 0;
}

export function bumpSemver(current, bump) {
	const parsed = parseSemver(current);
	if (!parsed) throw new Error(`Invalid current SemVer: "${current}"`);
	if (bump === 'major') return `${parsed.major + 1}.0.0`;
	if (bump === 'minor') return `${parsed.major}.${parsed.minor + 1}.0`;
	if (bump === 'patch') return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
	throw new Error(`Unsupported bump "${bump}"`);
}

export function semverToVersionCode(version, previousVersionCode = 0) {
	const parsed = parseSemver(version);
	if (!parsed) throw new Error(`Invalid SemVer for versionCode: "${version}"`);
	const computed = parsed.major * 1_000_000 + parsed.minor * 1_000 + parsed.patch;
	return Math.max(computed, Number(previousVersionCode || 0) + 1);
}

export function parseConventionalCommit({ hash, shortHash, subject, body = '' }) {
	const trimmedSubject = String(subject ?? '').trim();
	if (!trimmedSubject) return null;
	if (/^Merge (pull request|branch|remote-tracking branch)\b/i.test(trimmedSubject)) return null;
	if (/^chore\(release\):/i.test(trimmedSubject)) return null;

	const headerMatch = trimmedSubject.match(
		/^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<breaking>!)?:\s*(?<description>.+)$/
	);
	const breakingFooterMatch = String(body ?? '').match(/^BREAKING[ -]CHANGE:\s*(.+)$/m);

	if (!headerMatch || !headerMatch.groups) {
		return {
			hash,
			shortHash,
			type: 'other',
			scope: null,
			description: trimmedSubject,
			breaking: Boolean(breakingFooterMatch),
			breakingNote: breakingFooterMatch ? breakingFooterMatch[1].trim() : null,
			category: breakingFooterMatch ? 'breaking' : 'improvements',
			bump: breakingFooterMatch ? 'major' : 'patch'
		};
	}

	const type = headerMatch.groups.type.toLowerCase();
	const scope = headerMatch.groups.scope?.trim() || null;
	const description = headerMatch.groups.description.trim();
	const breaking = headerMatch.groups.breaking === '!' || Boolean(breakingFooterMatch);
	const breakingNote = breakingFooterMatch ? breakingFooterMatch[1].trim() : null;

	let category = 'maintenance';
	let bump = 'none';

	if (breaking) {
		category = 'breaking';
		bump = 'major';
	} else if (type === 'feat') {
		category = 'features';
		bump = 'minor';
	} else if (type === 'fix' || type === 'revert') {
		category = 'fixes';
		bump = 'patch';
	} else if (type === 'perf' || type === 'refactor') {
		category = 'improvements';
		bump = 'patch';
	}

	return {
		hash,
		shortHash,
		type,
		scope,
		description,
		breaking,
		breakingNote,
		category,
		bump
	};
}

export function determineReleasePlan({
	commits,
	baseVersion,
	previousTag = null,
	previousVersionCode = 1,
	releaseAs = 'auto'
}) {
	const parsedCommits = commits.map(parseConventionalCommit).filter(Boolean);
	let detectedBump = 'none';
	for (const commit of parsedCommits) {
		if (BUMP_RANK[commit.bump] > BUMP_RANK[detectedBump]) {
			detectedBump = commit.bump;
		}
	}

	const normalizedReleaseAs = String(releaseAs || 'auto').trim();
	let nextVersion = null;
	let appliedBump = detectedBump;

	if (normalizedReleaseAs === 'auto') {
		if (detectedBump === 'none') {
			return {
				released: false,
				reason: 'No user-facing changes since last release.',
				commits: parsedCommits
			};
		}
		nextVersion = bumpSemver(baseVersion, detectedBump);
	} else if (['major', 'minor', 'patch'].includes(normalizedReleaseAs)) {
		appliedBump = normalizedReleaseAs;
		nextVersion = bumpSemver(baseVersion, normalizedReleaseAs);
	} else if (parseSemver(normalizedReleaseAs)) {
		nextVersion = normalizedReleaseAs.replace(/^v/i, '');
		if (compareSemver(nextVersion, baseVersion) <= 0) {
			throw new Error(
				`Explicit release version "${nextVersion}" must be greater than current "${baseVersion}".`
			);
		}
		appliedBump = 'explicit';
	} else {
		throw new Error(
			`Unsupported --release-as value "${normalizedReleaseAs}". Expected auto, patch, minor, major, or X.Y.Z.`
		);
	}

	const tag = `v${nextVersion}`;
	const versionCode = semverToVersionCode(nextVersion, previousVersionCode);

	return {
		released: true,
		version: nextVersion,
		tag,
		previousTag,
		versionCode,
		bump: appliedBump,
		commits: parsedCommits
	};
}

function formatCommitBullet(commit, repo) {
	const repoUrl = `https://github.com/${repo}`;
	const cleanDescription = commit.description.replace(
		/\(#(\d+)\)/g,
		(_, pr) => `([#${pr}](${repoUrl}/pull/${pr}))`
	);
	const scopePrefix = commit.scope ? `**${commit.scope}:** ` : '';
	const commitLink = commit.hash
		? ` ([${commit.shortHash || commit.hash.slice(0, 7)}](${repoUrl}/commit/${commit.hash}))`
		: '';
	const suffix = commit.breakingNote ? ` — **Breaking:** ${commit.breakingNote}` : '';
	return `- ${scopePrefix}${cleanDescription}${suffix}${commitLink}`;
}

export function renderReleaseNotes({
	version,
	tag,
	previousTag,
	commits,
	repo = 'catinrage/ascend',
	date = new Date().toISOString().slice(0, 10),
	includeHeading = false
}) {
	const repoUrl = `https://github.com/${repo}`;
	const compareUrl = previousTag
		? `${repoUrl}/compare/${previousTag}...${tag}`
		: `${repoUrl}/commits/${tag}`;

	const sections = [
		{ key: 'breaking', title: 'Breaking Changes' },
		{ key: 'features', title: 'Features' },
		{ key: 'fixes', title: 'Bug Fixes' },
		{ key: 'improvements', title: 'Improvements' }
	];

	const lines = [];
	if (includeHeading) {
		lines.push(`## [${version}](${compareUrl}) (${date})`, '');
	}

	let renderedCount = 0;
	for (const section of sections) {
		const matching = commits.filter((c) => c.category === section.key);
		if (matching.length === 0) continue;
		lines.push(`### ${section.title}`, '');
		for (const commit of matching) {
			lines.push(formatCommitBullet(commit, repo));
			renderedCount += 1;
		}
		lines.push('');
	}

	if (renderedCount === 0) {
		const maintenance = commits.filter((c) => c.category === 'maintenance');
		if (maintenance.length > 0) {
			lines.push('### Maintenance', '');
			for (const commit of maintenance) {
				lines.push(formatCommitBullet(commit, repo));
			}
			lines.push('');
		} else {
			lines.push(`- Maintenance release ${tag}.`, '');
		}
	}

	lines.push(`**Full Changelog**: ${compareUrl}`);
	return lines.join('\n');
}

export function prependChangelog(existingContent, sectionMarkdown) {
	const header = '# Changelog\n\nAll notable changes to Ascend are documented in this file.\n';
	const trimmedExisting = String(existingContent ?? '').trim();
	if (!trimmedExisting) {
		return `${header}\n${sectionMarkdown.trim()}\n`;
	}
	const bodyWithoutHeader = trimmedExisting
		.replace(/^#\s+Changelog\b[^\n]*\n+(?:All notable changes[^\n]*\n+)?/i, '')
		.trim();
	if (!bodyWithoutHeader) {
		return `${header}\n${sectionMarkdown.trim()}\n`;
	}
	return `${header}\n${sectionMarkdown.trim()}\n\n${bodyWithoutHeader}\n`;
}

function git(args) {
	return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function readGitCommits(previousTag) {
	const format = '%H%x1f%h%x1f%s%x1f%b%x1e';
	const raw = previousTag
		? git(['log', `${previousTag}..HEAD`, `--format=${format}`])
		: git(['log', '-n', '20', 'HEAD', `--format=${format}`]);
	if (!raw) return [];
	return raw
		.split('\x1e')
		.map((entry) => entry.trim())
		.filter(Boolean)
		.map((entry) => {
			const [hash = '', shortHash = '', subject = '', body = ''] = entry.split('\x1f');
			return { hash: hash.trim(), shortHash: shortHash.trim(), subject: subject.trim(), body };
		});
}

function parseCliArgs(argv) {
	const options = {
		repo: 'catinrage/ascend',
		releaseAs: 'auto',
		notesOut: '',
		githubOutput: '',
		dryRun: false
	};
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === '--repo') options.repo = argv[++i] ?? options.repo;
		else if (arg === '--release-as') options.releaseAs = argv[++i] ?? options.releaseAs;
		else if (arg === '--notes-out') options.notesOut = argv[++i] ?? '';
		else if (arg === '--github-output') options.githubOutput = argv[++i] ?? '';
		else if (arg === '--dry-run') options.dryRun = true;
	}
	return options;
}

function writeOutputs(githubOutputPath, values) {
	if (!githubOutputPath) return;
	const lines = Object.entries(values).map(([key, val]) => `${key}=${String(val)}`);
	appendFileSync(githubOutputPath, `${lines.join('\n')}\n`, 'utf8');
}

function runCli() {
	const options = parseCliArgs(process.argv.slice(2));
	const pkgPath = resolve('package.json');
	const gradlePath = resolve('android/app/build.gradle');
	const changelogPath = resolve('CHANGELOG.md');

	const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
	const gradleContent = readFileSync(gradlePath, 'utf8');
	const currentCodeMatch = gradleContent.match(/\bversionCode\s+(\d+)/);
	const previousVersionCode = currentCodeMatch ? Number(currentCodeMatch[1]) : 1;

	const headSubject = git(['log', '-1', '--format=%s']);
	const tagsAtHead = git(['tag', '--points-at', 'HEAD'])
		.split('\n')
		.map((t) => t.trim())
		.filter((t) => /^v\d+\.\d+\.\d+$/.test(t));

	if (
		options.releaseAs === 'auto' &&
		(tagsAtHead.length > 0 || /^chore\(release\):/i.test(headSubject))
	) {
		console.log('HEAD is already tagged or is a release commit; skipping version bump.');
		writeOutputs(options.githubOutput, {
			released: 'false',
			version: pkg.version,
			tag: tagsAtHead[0] ?? `v${pkg.version}`,
			version_code: previousVersionCode
		});
		return;
	}

	const allTags = git(['tag', '-l', 'v*', '--sort=-v:refname'])
		.split('\n')
		.map((t) => t.trim())
		.filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
	const previousTag = allTags[0] ?? null;
	const baseVersion =
		previousTag && compareSemver(previousTag.slice(1), pkg.version) >= 0
			? previousTag.slice(1)
			: pkg.version;

	const commits = readGitCommits(previousTag);
	const plan = determineReleasePlan({
		commits,
		baseVersion,
		previousTag,
		previousVersionCode,
		releaseAs: options.releaseAs
	});

	if (!plan.released) {
		console.log(`Skipping release: ${plan.reason}`);
		writeOutputs(options.githubOutput, {
			released: 'false',
			version: baseVersion,
			tag: `v${baseVersion}`,
			version_code: previousVersionCode
		});
		return;
	}

	const releaseNotes = renderReleaseNotes({
		version: plan.version,
		tag: plan.tag,
		previousTag: plan.previousTag,
		commits: plan.commits,
		repo: options.repo,
		includeHeading: false
	});
	const changelogEntry = renderReleaseNotes({
		version: plan.version,
		tag: plan.tag,
		previousTag: plan.previousTag,
		commits: plan.commits,
		repo: options.repo,
		includeHeading: true
	});

	if (options.notesOut) {
		writeFileSync(resolve(options.notesOut), `${releaseNotes}\n`, 'utf8');
	}

	if (!options.dryRun) {
		const updatedPkgRaw = readFileSync(pkgPath, 'utf8').replace(
			/("version"\s*:\s*")[^"]+(")/,
			`$1${plan.version}$2`
		);
		writeFileSync(pkgPath, updatedPkgRaw, 'utf8');

		if (
			!/\bversionCode\s+\d+/.test(gradleContent) ||
			!/\bversionName\s+"[^"]+"/.test(gradleContent)
		) {
			throw new Error('Could not find versionCode/versionName in android/app/build.gradle');
		}
		const updatedGradle = gradleContent
			.replace(/\bversionCode\s+\d+/, `versionCode ${plan.versionCode}`)
			.replace(/\bversionName\s+"[^"]+"/, `versionName "${plan.version}"`);
		writeFileSync(gradlePath, updatedGradle, 'utf8');

		const existingChangelog = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8') : '';
		writeFileSync(changelogPath, prependChangelog(existingChangelog, changelogEntry), 'utf8');
	}

	console.log(`Prepared release ${plan.tag} (versionCode ${plan.versionCode}, bump: ${plan.bump})`);
	writeOutputs(options.githubOutput, {
		released: 'true',
		version: plan.version,
		tag: plan.tag,
		version_code: plan.versionCode
	});
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	runCli();
}
