import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-static-pwa-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const staticDirs = ['assets'];
          const staticFiles = ['sw.js', 'manifest.webmanifest', 'sitemap.xml', 'robots.txt'];
          if (fs.existsSync(distDir)) {
            for (const dir of staticDirs) {
              const src = path.resolve(__dirname, dir);
              const dest = path.resolve(distDir, dir);
              if (fs.existsSync(src)) {
                fs.cpSync(src, dest, {recursive: true, force: true});
              }
            }
            for (const file of staticFiles) {
              const src = path.resolve(__dirname, file);
              const dest = path.resolve(distDir, file);
              if (fs.existsSync(src)) {
                fs.copyFileSync(src, dest);
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
