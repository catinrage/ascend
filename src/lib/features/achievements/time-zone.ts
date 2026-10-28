/** The browser's time zone, so streaks and early starts follow the owner's own clock. */
export function browserTimeZone() {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
