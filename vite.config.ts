import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Written into the page, so that the live test knows which version is online
process.env.VITE_VERSION ||= 'local';

const project = (name: string) => ({
  extends: true as const,
  test: { name, include: [`tests/${name}/**/*.test.ts`] },
});

export default defineConfig({
  base: './',
  resolve: { alias: { '@data': fileURLToPath(new URL('demo/data.json', import.meta.url)) } },
  test: { projects: [project('unit'), project('data'), project('reference')] },
});
