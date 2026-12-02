// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],
  vite: {
    build: {
      // The 3D libraries are big but rarely change: give them their own files,
      // so a site update only re-downloads the (small) world code.
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (/node_modules[\/](three|@react-three|postprocessing|three-stdlib)[\/]/.test(id)) return 'vendor-3d';
          },
        },
      },
    },
  },
});
