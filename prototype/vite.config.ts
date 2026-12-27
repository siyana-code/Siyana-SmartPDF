import { defineConfig } from 'vite';

export default defineConfig({
  root: 'workspace',
  base: './',
  publicDir: '../public',
  worker: { format: 'es' },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
});
