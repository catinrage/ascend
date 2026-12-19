import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';

const resDir = resolve('android/app/src/main/res');
const iconSrc = resolve('static/brand/ascend-icon.png');
const logoSrc = resolve('static/brand/ascend-logo.png');

if (!existsSync(resDir)) {
	throw new Error('android/app/src/main/res does not exist. Run `npx cap add android` first.');
}

// 1. Replace mipmap launcher icons.
let copiedIcons = 0;
for (const entry of readdirSync(resDir, { withFileTypes: true })) {
	if (!entry.isDirectory() || !entry.name.startsWith('mipmap-')) continue;
	const mipmapDir = join(resDir, entry.name);
	for (const file of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
		const target = join(mipmapDir, file);
		if (existsSync(target)) {
			copyFileSync(iconSrc, target);
			copiedIcons += 1;
		}
	}
}

// 2. Notification small icon matching LocalNotifications.smallIcon = 'ic_stat_ascend'.
const drawableDir = join(resDir, 'drawable');
mkdirSync(drawableDir, { recursive: true });
copyFileSync(logoSrc, join(drawableDir, 'ic_stat_ascend.png'));

// 3. Dark launcher background.
const bgXmlPath = join(resDir, 'values/ic_launcher_background.xml');
if (existsSync(bgXmlPath)) {
	const xml = readFileSync(bgXmlPath, 'utf8');
	const updated = xml.replace(
		/(<color name="ic_launcher_background">)[^<]+(<\/color>)/,
		'$1#09090b$2'
	);
	writeFileSync(bgXmlPath, updated);
}

// 4. Dark window background so launch never flashes white.
const stylesPath = join(resDir, 'values/styles.xml');
if (existsSync(stylesPath)) {
	let xml = readFileSync(stylesPath, 'utf8');
	if (!xml.includes('android:windowBackground')) {
		xml = xml.replace(
			/(<style name="AppTheme\.NoActionBar"[^>]*>)/,
			'$1\n        <item name="android:windowBackground">@color/ic_launcher_background</item>'
		);
		writeFileSync(stylesPath, xml);
	} else {
		xml = xml.replace(
			/(<item name="android:windowBackground">)[^<]+(<\/item>)/,
			'$1@color/ic_launcher_background$2'
		);
		writeFileSync(stylesPath, xml);
	}
}

console.log(
	`Applied Ascend branding: updated ${copiedIcons} mipmap icons, notification icon, and dark theme values.`
);
