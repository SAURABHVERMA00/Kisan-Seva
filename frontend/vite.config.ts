import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // `@/components/...` instead of long `../../../components/...` paths.
    // Keep in step with "paths" in tsconfig.app.json.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // The backend's CORS_ALLOWED_ORIGINS lists http://localhost:5173, so the
    // port is fixed: fail loudly instead of silently moving to another one.
    port: 5173,
    strictPort: true,
  },
});
