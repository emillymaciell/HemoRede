import { cp, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const origem = fileURLToPath(new URL('../wwwroot/', import.meta.url));
const destino = fileURLToPath(new URL('./.recursos/', import.meta.url));
const legado = new Set(['app.js', 'index.html', 'mapa-doacao.js']);
await mkdir(destino, { recursive: true });
for (const item of await readdir(origem, { withFileTypes: true })) {
  if (!legado.has(item.name) && (item.isFile() || item.isDirectory())) {
    await cp(join(origem, item.name), join(destino, item.name), { recursive: true });
  }
}
