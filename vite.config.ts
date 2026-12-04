import { existsSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// The map is built from paper-shelf's generated index.json (git submodule at ./shelf).
function requireShelf(): Plugin {
  return {
    name: 'require-shelf',
    buildStart() {
      if (!existsSync(new URL('./shelf/index.json', import.meta.url))) {
        this.error('shelf/index.json is missing. Run `git submodule update --init` (or `npm run shelf:update`).');
      }
    },
  };
}

export default defineConfig({
  base: './', // works at https://<user>.github.io/paper-map/ and from any sub-path
  plugins: [requireShelf(), react()],
});
