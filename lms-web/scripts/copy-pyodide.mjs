// Копирует Pyodide (Python в WebAssembly) из node_modules в public/pyodide,
// чтобы py-worker грузил его с нашего сервера, а не из CDN. Запускается перед dev и build.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const src = dirname(require.resolve('pyodide/package.json'));
const dst = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'pyodide');
const files = ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

mkdirSync(dst, { recursive: true });
let copied = 0;
for (const f of files) {
  const from = join(src, f);
  const to = join(dst, f);
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
  copyFileSync(from, to);
  copied++;
}
console.log(`[pyodide] ${copied ? `скопировано файлов: ${copied}` : 'уже на месте'} → public/pyodide`);
