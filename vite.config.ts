import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // GitHub Pages serves the app under /fulbito/; futbolin.ar (Cloudflare) at the root.
  base: command === "serve" ? "/" : (process.env.FUTBOLIN_BASE ?? "/fulbito/"),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // React changes far less often than the app does, so keeping it in its
        // own chunk lets it stay cached across deploys.
        manualChunks: { react: ["react", "react-dom", "react-router-dom"] },
      },
    },
  },
}));
