import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "id.faisjahit.app",
  appName: "FAIS JAHIT",
  webDir: "out",
  backgroundColor: "#FFFFFF",
  android: {
    backgroundColor: "#FFFFFF",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      backgroundColor: "#FFFFFF",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#FFFFFF",
    },
  },
};

export default config;
