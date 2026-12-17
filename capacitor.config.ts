import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'live.osirisai.mobile',
  appName: 'OSIRIS',
  webDir: 'out',
  server: {
    url: process.env.OSIRIS_MOBILE_SERVER_URL || undefined,
    cleartext: false
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
