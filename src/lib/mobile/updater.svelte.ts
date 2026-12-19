import { Capacitor } from '@capacitor/core';
import {
	isNewerVersion,
	LATEST_RELEASE_API_URL,
	parseGitHubRelease,
	parseSemver,
	type ReleaseUpdate
} from '$lib/domain/updater';
import { errorMessage } from '$lib/errors';
import { AscendUpdater } from './updater-plugin';

const AUTO_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const STARTUP_CHECK_DELAY_MS = 2500;
const STORAGE_LAST_CHECK = 'ascend.updater.lastCheckedAt';
const STORAGE_DISMISSED_VERSION = 'ascend.updater.dismissedVersion';

export type UpdaterStatus =
	| 'idle'
	| 'checking'
	| 'up_to_date'
	| 'available'
	| 'downloading'
	| 'permission_required'
	| 'installing'
	| 'error';

function readStorage(key: string): string | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: string | null): void {
	if (typeof localStorage === 'undefined') return;
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		// Ignore quota / private-mode storage errors.
	}
}

const buildTimeVersion =
	typeof __ASCEND_APP_VERSION__ !== 'undefined' && parseSemver(__ASCEND_APP_VERSION__)
		? __ASCEND_APP_VERSION__
		: '0.0.1';

class AppUpdaterStore {
	currentVersion = $state<string>(buildTimeVersion);
	versionCode = $state<number | null>(null);
	status = $state<UpdaterStatus>('idle');
	available = $state<ReleaseUpdate | null>(null);
	dismissedVersion = $state<string | null>(readStorage(STORAGE_DISMISSED_VERSION));
	lastCheckedAt = $state<string | null>(readStorage(STORAGE_LAST_CHECK));
	progressPercent = $state<number>(0);
	downloadedBytes = $state<number>(0);
	totalBytes = $state<number>(0);
	error = $state<string>('');

	private initialized = false;
	private pendingReadyVersion: string | null = null;

	get isNativeAndroid(): boolean {
		return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
	}

	get shouldShowPrompt(): boolean {
		if (
			this.status === 'downloading' ||
			this.status === 'permission_required' ||
			this.status === 'installing'
		) {
			return this.available !== null;
		}
		if (!this.available) return false;
		return this.dismissedVersion !== this.available.version;
	}

	async init(): Promise<void> {
		if (this.initialized) return;
		this.initialized = true;

		if (this.isNativeAndroid) {
			try {
				const info = await AscendUpdater.getVersionInfo();
				if (parseSemver(info.versionName)) {
					this.currentVersion = info.versionName;
				}
				this.versionCode = info.versionCode;
				if (info.hasPendingApk && info.pendingVersion) {
					this.pendingReadyVersion = info.pendingVersion;
				}
			} catch {
				// Keep build-time version fallback.
			}
		}
	}

	async checkForUpdates(options: { manual?: boolean } = {}): Promise<void> {
		const manual = options.manual ?? false;
		await this.init();

		if (
			this.status === 'checking' ||
			this.status === 'downloading' ||
			this.status === 'installing'
		) {
			return;
		}

		if (!manual) {
			if (typeof navigator !== 'undefined' && !navigator.onLine) return;
			if (this.lastCheckedAt) {
				const elapsed = Date.now() - new Date(this.lastCheckedAt).getTime();
				if (!Number.isNaN(elapsed) && elapsed < AUTO_CHECK_INTERVAL_MS) {
					return;
				}
			}
		}

		const previousAvailable = this.available;
		this.status = 'checking';
		if (manual) this.error = '';

		try {
			const response = await fetch(LATEST_RELEASE_API_URL, {
				headers: { Accept: 'application/vnd.github+json' },
				cache: 'no-store'
			});

			const checkedIso = new Date().toISOString();
			this.lastCheckedAt = checkedIso;
			writeStorage(STORAGE_LAST_CHECK, checkedIso);

			if (response.status === 404) {
				this.available = null;
				this.status = 'up_to_date';
				return;
			}

			if (!response.ok) {
				throw new Error(`Update check failed (HTTP ${response.status}).`);
			}

			const payload = (await response.json()) as unknown;
			const release = parseGitHubRelease(payload);

			if (release && isNewerVersion(this.currentVersion, release.version)) {
				this.available = release;
				this.status = 'available';
				this.error = '';
			} else {
				this.available = null;
				this.status = 'up_to_date';
				this.error = '';
			}
		} catch (err) {
			if (manual) {
				this.available = previousAvailable;
				this.status = previousAvailable ? 'available' : 'error';
				this.error = errorMessage(err, 'Could not reach GitHub Releases. Check your connection.');
			} else {
				this.available = previousAvailable;
				this.status = previousAvailable ? 'available' : 'idle';
			}
		}
	}

	dismissCurrentUpdate(): void {
		if (!this.available) return;
		this.dismissedVersion = this.available.version;
		writeStorage(STORAGE_DISMISSED_VERSION, this.available.version);
	}

	async startUpdate(): Promise<void> {
		const target = this.available;
		if (!target) return;
		if (this.status === 'downloading' || this.status === 'installing') return;

		this.error = '';

		if (!this.isNativeAndroid) {
			if (typeof window !== 'undefined') {
				window.open(target.apkUrl, '_blank', 'noopener,noreferrer');
			}
			return;
		}

		if (this.pendingReadyVersion === target.version) {
			await this.launchNativeInstaller();
			return;
		}

		this.status = 'downloading';
		this.progressPercent = 0;
		this.downloadedBytes = 0;
		this.totalBytes = target.apkSizeBytes;

		const listenerPromise = AscendUpdater.addListener('downloadProgress', (event) => {
			this.downloadedBytes = event.downloadedBytes;
			if (event.totalBytes > 0) this.totalBytes = event.totalBytes;
			if (event.percent >= 0) this.progressPercent = event.percent;
		});

		try {
			await AscendUpdater.downloadApk({
				url: target.apkUrl,
				sha256: target.sha256 ?? '',
				version: target.version
			});
			this.progressPercent = 100;
			this.pendingReadyVersion = target.version;
			await this.launchNativeInstaller();
		} catch (err) {
			this.status = 'available';
			this.error = errorMessage(err, 'Could not download the update APK.');
		} finally {
			void listenerPromise.then((handle) => handle.remove()).catch(() => undefined);
		}
	}

	async openPermissionSettings(): Promise<void> {
		if (!this.isNativeAndroid) return;
		try {
			await AscendUpdater.openInstallPermissionSettings();
		} catch (err) {
			this.error = errorMessage(err, 'Could not open Android install settings.');
		}
	}

	async launchNativeInstaller(): Promise<void> {
		if (!this.isNativeAndroid) return;
		this.error = '';
		try {
			if (typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__) {
				const { flushMobileDatabase } = await import('./sqlite');
				await flushMobileDatabase();
			}
			const result = await AscendUpdater.installDownloadedApk();
			if (result.status === 'permission_required') {
				this.status = 'permission_required';
			} else {
				this.status = 'installing';
			}
		} catch (err) {
			this.pendingReadyVersion = null;
			this.status = 'available';
			this.error = errorMessage(err, 'Could not open the Android installer.');
		}
	}

	async handleAppResume(): Promise<void> {
		if (this.isNativeAndroid) {
			try {
				const info = await AscendUpdater.getVersionInfo();
				if (parseSemver(info.versionName)) {
					this.currentVersion = info.versionName;
				}
				this.versionCode = info.versionCode;

				if (this.available && !isNewerVersion(this.currentVersion, this.available.version)) {
					this.available = null;
					this.pendingReadyVersion = null;
					this.status = 'up_to_date';
					return;
				}

				if (
					this.status === 'permission_required' &&
					this.pendingReadyVersion &&
					info.canInstallPackages
				) {
					await this.launchNativeInstaller();
					return;
				}

				if (this.status === 'installing' && this.available) {
					this.status = 'available';
				}
			} catch {
				// Ignore transient native bridge errors on resume.
			}
		}

		void this.checkForUpdates({ manual: false });
	}
}

export const appUpdater = new AppUpdaterStore();

export function mountAppUpdater(): () => void {
	void appUpdater.init();

	const timer = setTimeout(() => {
		void appUpdater.checkForUpdates({ manual: false });
	}, STARTUP_CHECK_DELAY_MS);

	const onOnline = () => {
		void appUpdater.checkForUpdates({ manual: false });
	};
	window.addEventListener('online', onOnline);

	return () => {
		clearTimeout(timer);
		window.removeEventListener('online', onOnline);
	};
}
