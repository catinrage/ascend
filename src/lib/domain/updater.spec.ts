import { describe, expect, it } from 'vitest';
import {
	compareSemver,
	isNewerVersion,
	parseGitHubRelease,
	parseReleaseNotesMarkdown,
	parseSemver
} from './updater';
import {
	determineReleasePlan,
	parseConventionalCommit,
	prependChangelog,
	renderReleaseNotes,
	semverToVersionCode
} from '../../../scripts/release.mjs';

describe('in-app SemVer and GitHub Release parser', () => {
	it('parses and compares SemVer versions with or without v prefixes', () => {
		expect(parseSemver('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3 });
		expect(parseSemver('0.1.0')).toEqual({ major: 0, minor: 1, patch: 0 });
		expect(parseSemver('1.0.0-beta.1')).toBeNull();

		expect(compareSemver('0.1.0', '0.0.1')).toBe(1);
		expect(compareSemver('v0.1.0', '0.1.0')).toBe(0);
		expect(compareSemver('0.9.9', '1.0.0')).toBe(-1);

		expect(isNewerVersion('0.1.0', '0.1.1')).toBe(true);
		expect(isNewerVersion('0.2.0', '0.1.9')).toBe(false);
		expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false);
	});

	it('cleans GitHub release markdown into structured sections and scoped items', () => {
		const md = [
			'### Features',
			'',
			'- **mobile:** add standalone Capacitor app ([751e896](https://github.com/catinrage/ascend/commit/751e896))',
			'- **achievements:** badges and levels ([#5](https://github.com/catinrage/ascend/pull/5)) ([0c45787](https://github.com/catinrage/ascend/commit/0c45787))',
			'',
			'### Bug Fixes',
			'',
			'- **ci:** fix Android SDK setup ([6008060](https://github.com/catinrage/ascend/commit/6008060))',
			'',
			'**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.1.0...v0.2.0'
		].join('\n');

		expect(parseReleaseNotesMarkdown(md)).toEqual([
			{
				title: 'Features',
				items: [
					{ scope: 'mobile', text: 'add standalone Capacitor app' },
					{ scope: 'achievements', text: 'badges and levels (#5)' }
				]
			},
			{
				title: 'Bug Fixes',
				items: [{ scope: 'ci', text: 'fix Android SDK setup' }]
			}
		]);
	});

	it('extracts ascend.apk, size, and sha256 digest from GitHub Releases payload', () => {
		const sha = 'a'.repeat(64);
		const parsed = parseGitHubRelease({
			tag_name: 'v0.2.0',
			name: 'Ascend v0.2.0',
			draft: false,
			prerelease: false,
			published_at: '2026-12-19T10:00:00Z',
			html_url: 'https://github.com/catinrage/ascend/releases/tag/v0.2.0',
			body: '### Features\n\n- **updater:** in-app APK updates',
			assets: [
				{
					name: 'ascend-v0.2.0.apk',
					size: 15_200_000,
					browser_download_url:
						'https://github.com/catinrage/ascend/releases/download/v0.2.0/ascend-v0.2.0.apk'
				},
				{
					name: 'ascend.apk',
					size: 15_200_000,
					digest: `sha256:${sha.toUpperCase()}`,
					browser_download_url:
						'https://github.com/catinrage/ascend/releases/download/v0.2.0/ascend.apk'
				}
			]
		});

		expect(parsed).not.toBeNull();
		expect(parsed?.version).toBe('0.2.0');
		expect(parsed?.apkName).toBe('ascend.apk');
		expect(parsed?.sha256).toBe(sha);
		expect(parsed?.sections[0]?.items[0]).toEqual({
			scope: 'updater',
			text: 'in-app APK updates'
		});
	});

	it('ignores draft, prerelease, or APK-less releases', () => {
		expect(
			parseGitHubRelease({
				tag_name: 'v0.2.0',
				draft: true,
				assets: [
					{
						name: 'ascend.apk',
						browser_download_url:
							'https://github.com/catinrage/ascend/releases/download/v0.2.0/a.apk'
					}
				]
			})
		).toBeNull();
		expect(parseGitHubRelease({ tag_name: 'v0.2.0', assets: [] })).toBeNull();
	});
});

describe('automated SemVer release script logic', () => {
	it('classifies Conventional Commits and skips merge/release commits', () => {
		expect(
			parseConventionalCommit({
				hash: '1111111',
				subject: 'Merge pull request #5 from catinrage/feat'
			})
		).toBeNull();
		expect(
			parseConventionalCommit({
				hash: '2222222',
				subject: 'chore(release): v0.1.0 [skip ci]'
			})
		).toBeNull();

		expect(
			parseConventionalCommit({
				hash: '3333333',
				subject: 'feat(mobile)!: switch storage engine'
			})
		).toMatchObject({
			type: 'feat',
			scope: 'mobile',
			breaking: true,
			category: 'breaking',
			bump: 'major'
		});
	});

	it('computes minor/patch/major bumps, skips chore-only pushes, and generates monotonic versionCode', () => {
		const skipPlan = determineReleasePlan({
			commits: [
				{ hash: 'aaa1111', subject: 'docs: update README' },
				{ hash: 'bbb2222', subject: 'chore(deps): bump vitest' }
			],
			baseVersion: '0.1.0',
			previousTag: 'v0.1.0',
			previousVersionCode: 1000
		});
		expect(skipPlan.released).toBe(false);

		const minorPlan = determineReleasePlan({
			commits: [
				{ hash: 'ccc3333', shortHash: 'ccc3333', subject: 'fix(timer): prevent drift' },
				{ hash: 'ddd4444', shortHash: 'ddd4444', subject: 'feat(updater): add in-app updates' }
			],
			baseVersion: '0.1.0',
			previousTag: 'v0.1.0',
			previousVersionCode: 1000
		});
		expect(minorPlan).toMatchObject({
			released: true,
			version: '0.2.0',
			tag: 'v0.2.0',
			versionCode: 2000,
			bump: 'minor'
		});

		expect(semverToVersionCode('0.1.0', 1)).toBe(1000);
		expect(semverToVersionCode('0.1.1', 1000)).toBe(1001);
		expect(semverToVersionCode('1.0.0', 2000)).toBe(1_000_000);
		// Guarantees monotonic increment even if previousVersionCode was manually higher
		expect(semverToVersionCode('0.1.1', 5000)).toBe(5001);

		if (minorPlan.released) {
			const md = renderReleaseNotes({
				version: minorPlan.version,
				tag: minorPlan.tag,
				previousTag: minorPlan.previousTag,
				commits: minorPlan.commits,
				date: '2026-12-19',
				includeHeading: true
			});
			expect(md).toContain(
				'## [0.2.0](https://github.com/catinrage/ascend/compare/v0.1.0...v0.2.0)'
			);
			expect(md).toContain('### Features');
			expect(md).toContain('### Bug Fixes');

			const changelog = prependChangelog('', md);
			expect(changelog.startsWith('# Changelog\n')).toBe(true);
			const nextChangelog = prependChangelog(changelog, md.replace('0.2.0', '0.3.0'));
			expect(nextChangelog.indexOf('0.3.0')).toBeLessThan(nextChangelog.indexOf('0.2.0'));
		}
	});
});
