// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import icon from 'astro-icon';

// https://astro.build/config
export default defineConfig({
  // GitHub Pages project page: served under https://n1apl.github.io/creativestyle/
  site: 'https://n1apl.github.io',

  base: '/creativestyle/',

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [icon()]
});