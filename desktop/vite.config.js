import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import process from "node:process";
import { fileURLToPath } from "node:url";
const host = process.env.TAURI_DEV_HOST;
// `npm run build:web`: the browser version for sliptab.com/try, with the Tauri API answered by src/web.
const web = process.env.SLIPTAB_WEB === "1";
/** @param {string} f */
const shim = (f) => fileURLToPath(new URL(`./src/web/${f}.ts`, import.meta.url));

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [sveltekit()],
  resolve: web
    ? { alias: { "@tauri-apps/api/core": shim("core"), "@tauri-apps/api/event": shim("event"), "@tauri-apps/api/app": shim("app") } }
    : {},

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
