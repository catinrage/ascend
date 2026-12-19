import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
	appId: 'app.ascend.training',
	appName: 'Ascend',
	webDir: 'build-mobile',
	backgroundColor: '#09090b',
	android: {
		backgroundColor: '#09090b'
	},
	plugins: {
		StatusBar: {
			style: 'DARK',
			backgroundColor: '#09090b'
		},
		LocalNotifications: {
			smallIcon: 'ic_stat_ascend',
			iconColor: '#fafafa'
		}
	}
};

export default config;
