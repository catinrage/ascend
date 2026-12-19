export interface SemverParts {
	major: number;
	minor: number;
	patch: number;
}

export interface RawCommitInput {
	hash: string;
	shortHash?: string;
	subject: string;
	body?: string;
}

export interface ParsedConventionalCommit {
	hash: string;
	shortHash?: string;
	type: string;
	scope: string | null;
	description: string;
	breaking: boolean;
	breakingNote: string | null;
	category: 'breaking' | 'features' | 'fixes' | 'improvements' | 'maintenance';
	bump: 'major' | 'minor' | 'patch' | 'none';
}

export type ReleasePlan =
	| {
			released: false;
			reason: string;
			commits: ParsedConventionalCommit[];
	  }
	| {
			released: true;
			version: string;
			tag: string;
			previousTag: string | null;
			versionCode: number;
			bump: string;
			commits: ParsedConventionalCommit[];
	  };

export function parseSemver(raw: string): SemverParts | null;
export function compareSemver(a: string, b: string): -1 | 0 | 1;
export function bumpSemver(current: string, bump: 'major' | 'minor' | 'patch'): string;
export function semverToVersionCode(version: string, previousVersionCode?: number): number;
export function parseConventionalCommit(commit: RawCommitInput): ParsedConventionalCommit | null;
export function determineReleasePlan(input: {
	commits: RawCommitInput[];
	baseVersion: string;
	previousTag?: string | null;
	previousVersionCode?: number;
	releaseAs?: string;
}): ReleasePlan;
export function renderReleaseNotes(input: {
	version: string;
	tag: string;
	previousTag?: string | null;
	commits: ParsedConventionalCommit[];
	repo?: string;
	date?: string;
	includeHeading?: boolean;
}): string;
export function prependChangelog(existingContent: string, sectionMarkdown: string): string;
