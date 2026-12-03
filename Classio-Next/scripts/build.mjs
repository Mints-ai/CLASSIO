import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(join(root, '.classio-sites-'));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.rsc': 'text/x-component',
  '.png': 'image/png', '.woff2': 'font/woff2',
  '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.md': 'text/plain; charset=utf-8',
};

async function assetsFor(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = {};
  for (const entry of entries) {
    const full = join(directory, entry.name);
    const url = prefix + '/' + entry.name;
    if (entry.isDirectory()) Object.assign(files, await assetsFor(full, url));
    else if (types[extname(entry.name)]) {
      files[url] = { type: types[extname(entry.name)], data: (await readFile(full)).toString('base64') };
    }
  }
  return files;
}

try {
  for (const name of ['app','lib','public','package.json','tsconfig.json','postcss.config.mjs']) {
    await cp(join(root,name),join(temp,name), { recursive: true });
  }
  // Native Next.js request handlers are replaced by the Sites Worker for this build.
  await rm(join(temp,'app/api'),{recursive:true,force:true});
  await symlink(join(root,'node_modules'),join(temp,'node_modules'),'junction');
  await writeFile(join(temp,'next.config.mjs'),"import config from '../next.config.mjs';\nexport default { ...config, output: 'export' };\n");
  const build = spawnSync(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'build','--webpack'],{
    cwd:temp, stdio:'inherit',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_CLASSIO_STORAGE:'browser'},
  });
  if (build.status !== 0) throw new Error('Next.js export failed.');
  const assets = await assetsFor(join(temp,'out'));
  for (const route of ['index', 'login', 'management', 'teacher', 'student']) {
    if (!assets[`/${route}.html`]) throw new Error(`Missing exported page: ${route}.`);
  }
  const worker = await readFile(join(root,'worker/index.js'),'utf8');
  const output = join(root,'dist');
  await Promise.all([mkdir(join(output,'server'),{recursive:true}),mkdir(join(output,'.openai'),{recursive:true})]);
  await writeFile(join(output,'server/index.js'),`const assets = ${JSON.stringify(assets)};\n${worker}`);
  await cp(join(root,'.openai/hosting.json'),join(output,'.openai/hosting.json'));
  console.log('Bundled',Object.keys(assets).length,'Next.js assets.');
} finally {
  await rm(temp,{recursive:true,force:true});
}
