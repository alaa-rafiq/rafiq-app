import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/favicon-v3.png", "icons/apple-touch-icon.png"],
      manifest: {
        name: "رَفِيق — RAFIQ",
        short_name: "رَفِيق",
        description: "رفيقك في كل خطوة",
        lang: "ar",
        dir: "rtl",
        start_url: "/",
        display: "standalone",
        background_color: "#F8F7F1",
        theme_color: "#17666A",
        icons: [
          { src: "/icons/icon-192.png?v=8", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png?v=8", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png?v=8", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        importScripts: ["/push-sw.js"],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,png,svg,webp,woff2}"],
        globIgnores: ["index.html"],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }: any) => request.mode === "navigate",
            handler: "NetworkFirst" as const,
            options: { cacheName: "html-fresh", networkTimeoutSeconds: 5 }
          }
        ]
      }
    })
  ]
});
