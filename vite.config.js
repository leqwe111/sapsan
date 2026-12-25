import { defineConfig } from 'vite';

export default defineConfig({
  // Имя репозитория: без него GitHub Pages не найдёт скрипты и стили.
  base: '/sapsan/',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1000,
  },
});
