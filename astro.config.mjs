import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://inficoda.github.io',
  output: 'static',
  build: {
    assets: '_astro'
  }
});
