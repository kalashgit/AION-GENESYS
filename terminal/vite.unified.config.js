import { defineConfig } from 'vite';
import original from './vite.config.js';
import { localOnlyPlugin } from './local-access.js';
import { fixtureRadarPlugin } from '../radar/fixture-plugin.js';
export default defineConfig({
  ...original,
  plugins:[localOnlyPlugin(['/api/radar','/api/alerts/receipt']),fixtureRadarPlugin()],
  build:{...original.build,rollupOptions:{...original.build.rollupOptions,input:{...original.build.rollupOptions.input,radar:'radar.html'}}}
});
