// Sound and vibration when a timer ends, and keeping the screen awake while one runs.
// All of these are progressive enhancements the browser may refuse.
import { Capacitor } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';

type AlertSettings = { timerSound: number; timerVibration: number } | null | undefined;

let audioContext: AudioContext | null = null;

/** Unlocks audio; call from a tap so the chime can play later without one (iOS needs this). */
export async function primeAlertSound(settings: AlertSettings) {
	if (settings?.timerSound === 0) return;
	try {
		audioContext ??= new AudioContext();
		if (audioContext.state === 'suspended') await audioContext.resume();
	} catch {
		audioContext = null;
	}
}

function chime() {
	audioContext ??= new AudioContext();
	const start = audioContext.currentTime;
	// Two short rising tones, loud enough to hear across the gym floor.
	for (const [offset, frequency] of [
		[0, 880],
		[0.22, 1175]
	]) {
		const oscillator = audioContext.createOscillator();
		const gain = audioContext.createGain();
		oscillator.frequency.value = frequency;
		gain.gain.setValueAtTime(0.18, start + offset);
		gain.gain.exponentialRampToValueAtTime(0.001, start + offset + 0.35);
		oscillator.connect(gain).connect(audioContext.destination);
		oscillator.start(start + offset);
		oscillator.stop(start + offset + 0.35);
	}
}

/** Chimes and buzzes as the settings allow, e.g. when a rest runs out. */
export function timerAlert(settings: AlertSettings, pattern: number[] = [200, 100, 200]) {
	if (settings?.timerVibration !== 0) {
		navigator.vibrate?.(pattern);
		if (Capacitor.isNativePlatform()) {
			void Haptics.vibrate({ duration: 300 }).catch(() => undefined);
		}
	}
	if (settings?.timerSound === 0) return;
	try {
		chime();
	} catch {
		// Audio can be blocked until the page has been tapped.
	}
}

type Sentinel = { release: () => Promise<void>; released?: boolean };
type WakeLockApi = { request: (type: 'screen') => Promise<Sentinel> };

/** Keeps the screen on while `active`; re-acquired when the page is shown again. */
export function createScreenWakeLock() {
	let sentinel: Sentinel | null = null;
	return {
		async sync(active: boolean) {
			const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
			if (!active) {
				await sentinel?.release().catch(() => undefined);
				sentinel = null;
				return;
			}
			if (!api || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) {
				return;
			}
			try {
				sentinel = await api.request('screen');
			} catch {
				sentinel = null;
			}
		}
	};
}
