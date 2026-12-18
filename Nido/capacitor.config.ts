import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.nidohome.app',
  appName: 'Nido',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#04060e'
  },
  plugins: {
    // Lokale Geräte (Zähler, Shelly …) senden keine CORS-Header – native HTTP umgeht das auf Android
    CapacitorHttp: { enabled: true }
  },
  server: {
    androidScheme: 'http',
    cleartext: true
  }
};

export default config;
