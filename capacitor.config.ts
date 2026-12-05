import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sindulis.fitmeai',
  appName: 'FitMe',
  webDir: 'dist',
  backgroundColor: '#F5F7F5',
  plugins: {
    // Reminders scheduled on the device (src/data/reminders.ts): the white F logo, tinted brand green.
    LocalNotifications: { smallIcon: 'ic_stat_fitme', iconColor: '#1FA45B' },
    FirebaseAuthentication: {
      // Native sign-in returns credentials; the Firebase JS SDK signs in with them (single session source).
      skipNativeAuth: true,
      providers: ['google.com', 'apple.com', 'phone'],
    },
  },
};

export default config;
