// Starts the editor and, next to it, the local AI fill worker (it uses your Cloudflare login).
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const bin = (n) => path.join(root, 'node_modules', '.bin', n);
const run = (cmd, args) => spawn(bin(cmd), args, { cwd: root, stdio: 'inherit' });
const fill = run('wrangler', ['dev', '--config', 'worker/wrangler.toml', '--port', '5198', '--ip', 'localhost', '--show-interactive-dev-session=false']);
fill.on('exit', (code) => { if (code) console.log('AI fill is off (is wrangler signed in?). The rest of the editor works.'); });
const vite = run('vite', ['--port', '5199', '--strictPort']);
vite.on('exit', (code) => { fill.kill(); process.exit(code ?? 0); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { vite.kill(); fill.kill(); });
