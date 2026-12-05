// Vite config without imports, so it works with a plain `npx vite build` (no package.json).
// BASE_PATH is set by the GitHub Pages workflow ("/stoico/"); relative paths otherwise.
export default {
  base: process.env.BASE_PATH || './',
  server: {
    // shared/ lives next to web/
    fs: { allow: ['..'] },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
};
