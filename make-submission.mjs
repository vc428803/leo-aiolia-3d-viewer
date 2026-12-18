import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { terrainFiles } from './terrain-assets.mjs';

const studentId = process.argv[2] ?? '學號';
if (studentId !== '學號' && !/^[a-z0-9_-]{1,24}$/i.test(studentId)) {
  throw new Error('學號請使用英文字母、數字、底線或連字號。');
}

const directory = new URL('./island-submission/', import.meta.url);
const [html, bundle, binary, terrain] = await Promise.all([
  readFile(new URL('./index.html', import.meta.url), 'utf8'),
  readFile(new URL('./island.bundle.js', import.meta.url), 'utf8'),
  readFile(new URL('./leo-aiolia-web.glb', import.meta.url)),
  Promise.all(Object.entries(terrainFiles).map(async ([kind, file]) => [
    kind, 'data:model/gltf-binary;base64,' + (await readFile(new URL(file, import.meta.url))).toString('base64'),
  ])).then(Object.fromEntries),
]);
const model = 'data:model/gltf-binary;base64,' + binary.toString('base64');
const draftId = createHash('sha256').update(html).update(bundle).update(binary)
  .update(JSON.stringify(terrain)).digest('hex').slice(0, 16);
const tag = '<script id="island-app">' + bundle.replace(/<\/script/gi, '<\\/script') + '</script>';
const layout = html.replace(/<script defer id="island-app"[^>]*><\/script>/, '').replace('</body>', () => tag + '\n</body>');
const seedTag = '<script id="island-seed" type="application/json">';

if (!layout.includes(seedTag + '</script>') || layout === html) throw new Error('找不到島嶼 HTML 的打包位置。');
await mkdir(directory, { recursive: true });

async function save(name, lesson, editor) {
  const data = JSON.stringify({ model, terrain, lesson, editor, draftId }).replaceAll('<', '\\u003c');
  const offline = layout.replace(seedTag + '</script>', () => seedTag + data + '</script>');
  await writeFile(new URL(encodeURIComponent(name), directory), offline, 'utf8');
}

for (let lesson = 1; lesson <= 12; lesson++) {
  await save('island_v' + lesson + '.html', lesson, true);
}
await save(studentId + '_3D動態島.html', 12, false);
console.log('已產出 12 關編輯器與繳交版至 island-submission/');
