"use client";
import { useEffect } from "react";

/** Inisialisasi Capacitor (hanya aktif di dalam aplikasi Android). */
export function CapacitorInit() {
  useEffect(() => {
    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;
        const { StatusBar, Style } = await import("@capacitor/status-bar");
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: "#FFFFFF" });
        const { SplashScreen } = await import("@capacitor/splash-screen");
        await SplashScreen.hide();
        const { App } = await import("@capacitor/app");
        App.addListener("backButton", ({ canGoBack }) => {
          if (canGoBack) window.history.back();
          else App.exitApp();
        });
      } catch {
        /* berjalan di browser biasa — abaikan */
      }
    })();
  }, []);
  return null;
}
