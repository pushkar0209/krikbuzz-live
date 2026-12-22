import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "live.krikbuzz.app",
  appName: "Krikbuzz Live",
  webDir: "www",
  server: {
    url: "https://krikbuzz-live-gamma.vercel.app",
    cleartext: false,
    allowNavigation: [
      "krikbuzz-live-gamma.vercel.app",
      "krikbuzz-live-api-jo7s.onrender.com",
    ],
  },
  android: {
    backgroundColor: "#080B12",
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: "#080B12",
    contentInset: "automatic",
  },
};

export default config;
