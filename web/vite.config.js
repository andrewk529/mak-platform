import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build also works from a subfolder (GitHub Pages: /mak-platform/).
  base: "./",
  server: { port: 5173 },
  // The in-browser demo chain (EVM) is its own lazily loaded chunk.
  build: { chunkSizeWarningLimit: 1000 },
});
