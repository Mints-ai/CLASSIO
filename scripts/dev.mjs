import { createServer } from 'node:http';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { host: { type: 'string' }, port: { type: 'string' }, strictPort: { type: 'boolean' } },
});
const host = values.host || process.env.HOST || '127.0.0.1';
const port = Number(values.port || process.env.PORT || 4173);
await import('./build.mjs');
const { default: worker } = await import('../dist/server/index.js');
createServer(async (input, output) => {
  const request = new Request(new URL(input.url, 'http://' + input.headers.host), {
    method: input.method, headers: input.headers,
  });
  const response = await worker.fetch(request, {});
  output.writeHead(response.status, Object.fromEntries(response.headers));
  output.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, host);
