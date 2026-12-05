import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // čas sestavení (posílá se se zpětnou vazbou)
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  server: {
    host: true,
    // changeOrigin: false + xfwd → API vidí původní Host (kontrola Origin proti CSRF) a cookie relace projde beze změny
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false, xfwd: true } },
  },
});
