import type { CapacitorConfig } from '@capacitor/cli';

/*
 * The App Store edition: the game built with STORE=1 (npm run build:store)
 * and bundled whole into an iPhone and iPad app. Nothing is loaded from the
 * web. The scheme and hostname must never change: the web view's saved data
 * belongs to them (the progress is mirrored natively too, see
 * src/native/saveMirror.ts).
 */
const config: CapacitorConfig = {
  appId: 'com.swigrid.metrotrip',
  appName: 'Metro na výlete',
  webDir: 'dist-store',
  backgroundColor: '#0f1834',
  server: { iosScheme: 'capacitor', hostname: 'localhost' },
  ios: {
    scheme: 'App',
    contentInset: 'never',
    scrollEnabled: false,
    allowsLinkPreview: false,
    backgroundColor: '#0f1834',
  },
};

export default config;
