// Tauri doesn't have a Node.js server to do proper SSR
// so we use adapter-static with a fallback to index.html to put the site in SPA mode
// See: https://svelte.dev/docs/kit/single-page-apps
// See: https://v2.tauri.app/start/frontend/sveltekit/ for more info
import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter(
      process.env.SLIPTAB_WEB === "1"
        ? { pages: "build-web", assets: "build-web", fallback: "index.html" } // sliptab.com/try
        : { fallback: "index.html" },
    ),
    paths: { base: process.env.SLIPTAB_WEB === "1" ? "/try" : "" },
  },
};

export default config;
