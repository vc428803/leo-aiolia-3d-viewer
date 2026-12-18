import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream';
import { terrainFiles } from './terrain-assets.mjs';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/character.html', ['character.html', 'text/html; charset=utf-8']],
  ['/island.bundle.js', ['island.bundle.js', 'text/javascript; charset=utf-8']],
  ['/leo-aiolia.glb', ['leo-aiolia.glb', 'model/gltf-binary']],
  ['/leo-aiolia-web.glb', ['leo-aiolia-web.glb', 'model/gltf-binary']],
  ...Object.values(terrainFiles).map(file => [file.slice(1), [file, 'model/gltf-binary']]),
]);

const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const entry = files.get(path);
  if (!entry || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }

  const [name, type] = entry;
  const file = new URL(name, import.meta.url);
  try {
    const { size } = await stat(file);
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': size });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    pipeline(createReadStream(file), response, () => {});
  } catch {
    response.writeHead(404).end();
  }
});

const port = Number(process.argv[2] || 8080);
server.listen(port, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}/`);
});
