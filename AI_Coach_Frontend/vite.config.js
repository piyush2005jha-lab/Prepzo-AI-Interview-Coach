import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: true,
  },
  build: {
    cssCodeSplit: true,
    sourcemap: false,
    minify: "esbuild",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("/react/") ||
            id.includes("\\react\\") ||
            id.includes("/react-dom/") ||
            id.includes("\\react-dom\\") ||
            id.includes("/react-router-dom/") ||
            id.includes("\\react-router-dom\\") ||
            id.includes("/@remix-run/router/") ||
            id.includes("\\@remix-run\\router\\")
          ) {
            return "react-vendor";
          }
        },
      },
    },
  },
});
