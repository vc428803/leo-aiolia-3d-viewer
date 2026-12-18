import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const input = await readFile(new URL('../leo-aiolia.glb', import.meta.url));
const jsonSize = input.readUInt32LE(12);
if (input.toString('ascii', 0, 4) !== 'glTF' || input.readUInt32LE(4) !== 2
  || input.toString('ascii', 16, 20) !== 'JSON' || input.toString('ascii', 24 + jsonSize, 28 + jsonSize) !== 'BIN\0') {
  throw new Error('Expected an embedded glTF 2.0 model.');
}
const model = JSON.parse(input.toString('utf8', 20, 20 + jsonSize));
const binary = input.subarray(28 + jsonSize);
if (model.buffers.length !== 1 || model.images.some(image => image.bufferView === undefined)) {
  throw new Error('Expected a single buffer and embedded textures.');
}

const textures = new Map();
function useTexture(ref, size, options) {
  if (ref) textures.set(model.textures[ref.index].source, { size, options });
}
for (const material of model.materials) {
  useTexture(material.pbrMetallicRoughness?.baseColorTexture, 1536, { quality: 90 });
  useTexture(material.normalTexture, 1280, { lossless: true });
  useTexture(material.pbrMetallicRoughness?.metallicRoughnessTexture, 1024, { lossless: true });
}

const images = new Map();
await Promise.all(model.images.map(async (image, index) => {
  const settings = textures.get(index);
  if (!settings) throw new Error('Texture role is missing.');
  const { byteOffset = 0, byteLength } = model.bufferViews[image.bufferView];
  const original = binary.subarray(byteOffset, byteOffset + byteLength);
  const optimized = await sharp(original)
    .resize({ width: settings.size, height: settings.size, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .webp({ ...settings.options, effort: 5 })
    .toBuffer();
  images.set(image.bufferView, optimized);
  image.mimeType = 'image/webp';
  console.log(image.name, byteLength, '→', optimized.length, 'bytes');
}));

for (const texture of model.textures) {
  const { source } = texture;
  texture.extensions = { ...texture.extensions, EXT_texture_webp: { source } };
  delete texture.source;
}
model.extensionsUsed = [...new Set([...(model.extensionsUsed ?? []), 'EXT_texture_webp'])];
model.extensionsRequired = [...new Set([...(model.extensionsRequired ?? []), 'EXT_texture_webp'])];

const align = size => (size + 3) & ~3;
const chunks = [];
let offset = 0;
for (const [index, view] of model.bufferViews.entries()) {
  const originalOffset = view.byteOffset ?? 0;
  const bytes = images.get(index) ?? binary.subarray(originalOffset, originalOffset + view.byteLength);
  view.byteOffset = offset;
  view.byteLength = bytes.length;
  const padded = align(bytes.length);
  chunks.push(bytes, Buffer.alloc(padded - bytes.length));
  offset += padded;
}
model.buffers[0].byteLength = offset;

const json = Buffer.from(JSON.stringify(model));
const jsonChunk = Buffer.alloc(align(json.length), ' ');
json.copy(jsonChunk);
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(header.length + jsonChunk.length + 8 + offset, 8);
header.writeUInt32LE(jsonChunk.length, 12);
header.write('JSON', 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(offset);
binHeader.write('BIN\0', 4);
const output = Buffer.concat([header, jsonChunk, binHeader, ...chunks]);
await writeFile(new URL('../leo-aiolia-web.glb', import.meta.url), output);
console.log('GLB', input.length, '→', output.length, 'bytes');
