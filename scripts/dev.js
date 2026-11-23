import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['--use-env-proxy', 'radar/server.js'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'terminal/vite.config.js'], { stdio: 'inherit' }),
];
let stopped = false;
function stop(code = 0) {
  if (stopped) return;
  stopped = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop());
for (const child of children) {
  child.once('error', error => { console.error(error.message); stop(1); });
  child.once('exit', code => stop(code ?? 0));
}
