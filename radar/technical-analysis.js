import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sentinelMarketView, sentinelFrames } from './sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const program = 'scripts.terminal_market_analysis';

export function createTechnicalAnalysis(python) {
  let running = false;
  const cache = new Map();
  return async (db, instrument, interval) => {
    if (!SENTINEL_PRODUCTS.includes(instrument) || !sentinelFrames.includes(interval)) throw new TypeError('Invalid market selection');
    const bars = sentinelMarketView(db, instrument, interval);
    if (!bars.length) return null;
    const key = `${instrument}/${interval}`;
    const identity = JSON.stringify(bars.map(bar => [bar.start_ts, bar.revision]));
    const previous = cache.get(key);
    if (previous?.identity === identity) return previous.result;
    if (running) throw new Error('ANALYSIS_BUSY');
    running = true;
    try {
      const result = await new Promise((resolve, reject) => {
        const child = spawn(python, ['-m', program], {
          cwd: root, env: { LC_ALL: 'C.UTF-8', OPENBLAS_NUM_THREADS: '1' },
          stdio: ['pipe', 'pipe', 'ignore'], timeout: 8000, killSignal: 'SIGKILL',
        });
        let output = '';
        child.stdout.setEncoding('utf8').on('data', chunk => {
          output += chunk;
          if (output.length > 500_000) child.kill('SIGKILL');
        });
        child.once('error', reject);
        child.stdin.on('error', reject);
        child.once('close', code => {
          if (code !== 0) return reject(new Error('ANALYSIS_UNAVAILABLE'));
          try { resolve(JSON.parse(output)); }
          catch { reject(new Error('ANALYSIS_OUTPUT_INVALID')); }
        });
        child.stdin.end(JSON.stringify({ bars, interval }));
      });
      cache.set(key, { identity, result });
      return result;
    } finally {
      running = false;
    }
  };
}
