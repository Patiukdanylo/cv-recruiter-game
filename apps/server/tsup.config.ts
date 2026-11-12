import { defineConfig } from 'tsup';

// Bundle @cv/shared (it ships TypeScript source) into the server output.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  clean: true,
  noExternal: ['@cv/shared'],
});
