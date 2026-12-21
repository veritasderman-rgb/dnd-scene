import { defineConfig } from 'vitest/config';

// Samostatná konfigurace: `vite build` zůstává beze změny, testy běží v prostředí node.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'api/**/*.test.ts'],
  },
});
