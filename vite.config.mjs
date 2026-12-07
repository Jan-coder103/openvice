import { defineConfig } from 'vite';
import { checkAssets } from './scripts/check-assets.mjs';

let publicDir;
export default defineConfig({
  plugins: [{
    name: 'reviewed-public-assets',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    async buildStart() {
      if (!publicDir) throw new Error('Reviewed public asset directory is required.');
      await checkAssets({ publicDir });
    },
  }],
});
