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
        background_color: "#F5EFE4",
        theme_color: "#4F6A5B",
        icons: [
          { src: "/icons/icon-192.png?v=6", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png?v=6", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png?v=6", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: { importScripts: ["/push-sw.js"], skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true, globPatterns: ["**/*.{js,css,html,png,svg,webp,woff2}"] }
    })
  ]
});
