import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(({ command }) => ({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) }
  },
  // A built app can never use the mock sign-in, even if the flag or NODE_ENV is set by mistake.
  define: command === "build" ? { "import.meta.env.VITE_USE_MOCK_AUTH": JSON.stringify("false") } : {},
  // The API's CORS allowlist only knows port 5173, so fail instead of moving to another port.
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8010",
        changeOrigin: true
      },
      "/me": {
        target: "http://127.0.0.1:8010",
        changeOrigin: true
      }
    }
  },
  preview: { port: 5173, strictPort: true },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    fileParallelism: false,
    // Whole-page tests are slow in jsdom, and CI machines are slower than ours.
    testTimeout: 60_000,
    unstubEnvs: true
  }
}));
