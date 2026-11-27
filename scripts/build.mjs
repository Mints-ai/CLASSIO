import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf',
  '.md': 'text/plain; charset=utf-8',
};

async function bundle(directory, prefix = '') {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const filename = join(directory, entry.name);
    const path = prefix + '/' + entry.name;
    if (entry.isDirectory()) files.push(...await bundle(filename, path));
    else if (mime[extname(entry.name)]) {
      files.push([path, { type: mime[extname(entry.name)], data: (await readFile(filename)).toString('base64') }]);
    }
  }
  return files;
}

const assets = Object.fromEntries(await bundle('public'));
const worker = await readFile('worker/index.js', 'utf8');
await mkdir('dist/server', { recursive: true });
await writeFile('dist/server/index.js', 'const assets = ' + JSON.stringify(assets) + ';\n' + worker);
console.log('Bundled', Object.keys(assets).length, 'Classio assets.');
