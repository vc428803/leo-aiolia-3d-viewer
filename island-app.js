import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { fitDecoration, IslandWorld, PLINTH } from './island-world.js';

const $ = id => document.getElementById(id);
const originalHtml = '<!doctype html>\n' + document.documentElement.outerHTML;
const storedSeed = $('island-seed').textContent.trim();
const exported = storedSeed ? JSON.parse(storedSeed) : null;
const lesson = exported?.lesson ?? 12;
const bundleSource = document.currentScript?.textContent;
const storageKey = exported
  ? 'leo-aiolia-' + (exported.editor ? 'lesson-' + lesson : 'export-' + (exported.draftId ?? 'legacy') + ':' + location.pathname)
  : 'leo-aiolia-islands-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const assetUrl = new URL('./leo-aiolia.glb', document.baseURI).href;
const newId = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const initial = {
  world: { time: 'dawn', weather: 'clear', style: 'low', waveHeight: .10, waveSpeed: 1, snap: false },
  islands: [
    {
      id: 'leo', x: 0, z: 0, radius: 4.7, color: '#758754', hero: true,
      title: '獅子宮', desc: '艾奧里亞守護的黃金聖域。石台上的角色穿著獅子座黃金聖衣。', url: 'https://vc428803.github.io/leo-aiolia-3d-viewer/character.html',
      building: { type: 'temple', x: -.25, z: -2.45, color: '#d8b98c', size: 1.05, angle: 0 },
      decor: [
        { id: 'tree-a', type: 'tree', x: -2.51, z: -.9, size: 1.35 },
        { id: 'tree-b', type: 'tree', x: 2.6, z: -.42, size: 1.1 },
        { id: 'flowers-a', type: 'flower', x: -2.07, z: 1.49, size: 1.0 },
        { id: 'flowers-b', type: 'flower', x: 2.38, z: 1.39, size: 1.1 },
        { id: 'rock-a', type: 'rock', x: 1.56, z: 2.65, size: .92 },
        { id: 'rock-b', type: 'rock', x: -1.72, z: 2.50, size: 1.1 },
      ],
    },
    {
      id: 'beacon', x: 9.4, z: -4.4, radius: 2.9, color: '#70926e', hero: false,
      title: '晨星燈塔', desc: '群島的航海地標。入夜後，暖光為往返的小船指引方向。', url: '',
      building: { type: 'tower', x: -.18, z: -.24, color: '#d8c6a7', size: 1.05, angle: 0 },
      decor: [
        { id: 'tree-c', type: 'tree', x: -1.47, z: .60, size: 1.1 },
        { id: 'tree-d', type: 'tree', x: 1.28, z: -.5, size: .82 },
        { id: 'rock-c', type: 'rock', x: .94, z: 1.3, size: .84 },
      ],
    },
  ],
  floats: [
    { id: 'buoy-a', type: 'buoy', x: 5.4, z: 2.32 },
    { id: 'buoy-b', type: 'buoy', x: -3.65, z: 5 },
    { id: 'reef-a', type: 'reef', x: 5.75, z: -4.5 },
  ],
  routes: [{ id: 'ferry', from: 'leo', to: 'beacon', type: 'boat' }],
};

function restore() {
  const valid = input => input?.world && Array.isArray(input.islands) && Array.isArray(input.floats) && Array.isArray(input.routes);
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch (error) {
    console.warn('無法讀取瀏覽器存檔', error);
  }
  const fallback = exported?.state ?? initial;
  const result = structuredClone(valid(saved) ? saved : fallback);
  if (lesson < 4) Object.assign(result.world, initial.world, { waveHeight: 0, waveSpeed: 0 });
  if (lesson < 5) { result.floats = []; result.routes = []; }
  for (const island of result.islands) {
    if (lesson < 2) island.building.type = 'none';
    if (lesson < 3) island.decor = [];
    for (const item of island.decor) fitDecoration(item, island.radius);
  }
  return result;
}

let state = restore();
let editing = exported?.editor === true || lesson < 6 || (!exported && new URLSearchParams(location.search).get('edit') === '1');
let editorExpanded = false;
let editorViewportFrame = 0;
let editorViewportReference = { width: innerWidth, height: innerHeight };
let tab = 'islands';
let selected = state.islands[0]?.id;
let selectedDecor;
let selectedFloat = state.floats[0]?.id;
let selectedRoute = state.routes[0]?.id;
let hovered;
let activeInfo;
let travel;
let tour;
let sailing;
let noticeTimer;
const undoStack = [];
const redoStack = [];
const keys = new Set();
function createWorld() {
  try { return new IslandWorld($('viewport'), lesson); }
  catch (error) {
    $('status').textContent = '此瀏覽器無法啟用 WebGL，請改用支援 WebGL 2 的瀏覽器。';
    throw error;
  }
}
const world = createWorld();
const camera = new T.PerspectiveCamera(38, 1, .09, 460);
const canvas = world.renderer.domElement;
canvas.setAttribute('aria-label', '拖曳檢視 3D 群島');
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = .08;
controls.maxPolarAngle = Math.PI * .48;
controls.minDistance = 3;
controls.maxDistance = 260;
controls.listenToKeyEvents(canvas);
canvas.tabIndex = 0;

function toast(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 3100);
}

function updateButtons() {
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
}

function saveHistory(previous) {
  if (lesson < 11) return;
  undoStack.push(previous);
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
}
function commit(change, { panel = false, scenery = true, previous } = {}) {
  const before = previous ?? JSON.stringify(state);
  change();
  if (before === JSON.stringify(state)) return;
  saveHistory(before);
  if (scenery) rebuild();
  updateButtons();
  if (panel) renderPanel();
}

function history(back) {
  const from = back ? undoStack : redoStack;
  const to = back ? redoStack : undoStack;
  if (!from.length) return;
  to.push(JSON.stringify(state));
  state = JSON.parse(from.pop());
  if (!state.islands.some(island => island.id === selected)) selected = state.islands[0]?.id;
  rebuild();
  renderPanel();
  updateButtons();
}

const markers = new Map();
const dots = new Map();
function createMarker(island, title) {
  const bitmap = document.createElement('canvas');
  const paint = bitmap.getContext('2d');
  const font = 'bold 25px "Microsoft JhengHei", system-ui, sans-serif';
  paint.font = font;
  const label = Array.from(title).slice(0, 23).join('') + (Array.from(title).length > 23 ? '…' : '');
  bitmap.width = Math.ceil(paint.measureText(label).width + 32);
  bitmap.height = 61;
  paint.font = font;
  paint.lineWidth = 2;
  paint.strokeStyle = '#dfba77';
  paint.fillStyle = '#102731f2';
  paint.beginPath();
  if (paint.roundRect) paint.roundRect(1, 1, bitmap.width - 2, 45, 10);
  else paint.rect(1, 1, bitmap.width - 2, 45);
  paint.fill();
  paint.stroke();
  paint.beginPath();
  paint.moveTo(bitmap.width / 2, 46);
  paint.lineTo(bitmap.width / 2, 58);
  paint.stroke();
  paint.fillStyle = '#fff0d6';
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText(label, bitmap.width / 2, 24);
  const map = new T.CanvasTexture(bitmap);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.SpriteMaterial({
    map, transparent: true, depthWrite: false, sizeAttenuation: false, fog: false, toneMapped: false,
  });
  const sprite = new T.Sprite(material);
  sprite.center.set(.5, .15);
  sprite.name = title;
  const { building } = island;
  const roofHeight = { tower: 3.8, temple: 2.85, house: 1.9, none: 0 }[building.type];
  const height = Math.max(island.hero ? 5.32 : 1.40, roofHeight * building.size + .99);
  world.scene.add(sprite);
  return { sprite, ratio: bitmap.width / bitmap.height, height };
}

function rebuild() {
  world.rebuild(state);
  for (const { sprite } of markers.values()) {
    sprite.removeFromParent();
    sprite.material.map.dispose();
    sprite.material.dispose();
  }
  $('map').querySelectorAll('.map-dot').forEach(element => element.remove());
  markers.clear();
  dots.clear();
  const range = Math.max(14, ...state.islands.map(i => Math.max(Math.abs(i.x), Math.abs(i.z)) + i.radius)) * 1.18;
  state.islands.forEach(island => {
    const title = island.title || '未命名島嶼';
    if (lesson >= 8) markers.set(island.id, createMarker(island, title));
    if (lesson < 9) return;
    const dot = document.createElement('button');
    dot.className = 'map-dot';
    dot.setAttribute('aria-label', title);
    dot.title = title;
    dot.style.left = 50 + island.x / range * 45 + '%';
    dot.style.top = 50 + island.z / range * 45 + '%';
    dot.addEventListener('click', () => selectIsland(island.id));
    $('map').append(dot);
    dots.set(island.id, dot);
  });
  if (activeInfo && world.islands.has(activeInfo)) showInfo(activeInfo);
  else closeInfo();
}

function focus(nextPosition, nextTarget, immediate = false) {
  controls.enabled = false;
  travel = {
    start: performance.now(), from: camera.position.clone(), targetFrom: controls.target.clone(),
    to: nextPosition, targetTo: nextTarget, duration: immediate || reducedMotion ? 0 : 1000,
  };
  if (!travel.duration) updateTravel(performance.now());
}

function updateTravel(now) {
  if (!travel) return;
  const phase = travel.duration ? clamp((now - travel.start) / travel.duration, 0, 1) : 1;
  const eased = phase * phase * (3 - 2 * phase);
  camera.position.copy(travel.from).lerp(travel.to, eased);
  controls.target.copy(travel.targetFrom).lerp(travel.targetTo, eased);
  camera.lookAt(controls.target);
  if (phase === 1) {
    travel = null;
    controls.enabled = !sailing;
    controls.update();
  }
}

function holdEditorCamera() {
  if (sailing) return;
  travel = null;
  controls.enabled = true;
  const position = camera.position.clone();
  const target = controls.target.clone();
  // Drain OrbitControls' queued movement without rendering a different camera pose.
  controls.enableDamping = false;
  controls.update();
  camera.position.copy(position);
  controls.target.copy(target);
  controls.update();
  controls.enableDamping = true;
}

function overview(immediate = false) {
  closeInfo();
  const area = new T.Box3();
  for (const { x, z, radius } of state.islands) {
    area.expandByPoint(new T.Vector3(x - radius, 0, z - radius));
    area.expandByPoint(new T.Vector3(x + radius, 0, z + radius));
  }
  const center = area.getCenter(new T.Vector3());
  const size = area.getSize(new T.Vector3());
  const extent = Math.max(15, size.length());
  const halfWidth = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  const distance = Math.max(extent, (size.x * .55 + size.z * .10) / halfWidth);
  const target = center.clone().add(new T.Vector3(0, .95, 0));
  const position = center.add(new T.Vector3(distance * .17, distance * .46, distance * .89));
  focus(position, target, immediate);
}

function safeUrl(value) {
  try {
    if (!value.trim()) return null;
    const url = new URL(value, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function showInfo(id) {
  const island = world.islands.get(id)?.island;
  if (!island) return;
  activeInfo = id;
  $('info-title').textContent = island.title || '未命名島嶼';
  $('info-text').textContent = island.desc;
  const href = safeUrl(island.url);
  $('info-link').hidden = !href;
  if (href) {
    $('info-link').href = href;
    $('info-link').target = '_blank';
    $('info-link').rel = 'noopener noreferrer';
  }
  $('info').hidden = false;
  dots.forEach((dot, key) => dot.classList.toggle('active', key === id));
}

function closeInfo() {
  activeInfo = null;
  $('info').hidden = true;
  dots.forEach(dot => dot.classList.remove('active'));
}

function visit(id) {
  const island = world.islands.get(id)?.island;
  if (!island) return;
  showInfo(id);
  if (lesson < 6) return;
  const target = new T.Vector3(island.x, island.hero ? 2.66 : 1.75, island.z);
  const distance = Math.max(island.hero ? 9.5 : 7.5, island.radius * 1.65) * Math.max(1, .62 / camera.aspect);
  focus(target.clone().add(new T.Vector3(distance * .28, distance * .25, distance)), target);
}
function selectIsland(id) {
  stopTour();
  if (sailing) stopSailing();
  if (editing) {
    selected = id;
    selectedDecor = undefined;
    tab = 'islands';
    renderPanel();
  }
  visit(id);
  audio.chime();
}

const ray = new T.Raycaster();
const pointer = new T.Vector2();
function hit(event) {
  const box = canvas.getBoundingClientRect();
  pointer.set(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height);
  ray.setFromCamera(pointer, camera);
  const picked = ray.intersectObject(world.islandLayer, true)[0]?.object;
  for (let node = picked; node; node = node.parent) {
    if (node.userData.islandId) return node.userData.islandId;
  }
}
let down;
canvas.addEventListener('pointerdown', event => { down = [event.clientX, event.clientY]; });
canvas.addEventListener('pointermove', event => {
  hovered = lesson < 6 || editing || sailing || event.buttons ? undefined : hit(event);
  canvas.style.cursor = hovered ? 'pointer' : event.buttons ? 'grabbing' : 'grab';
});
canvas.addEventListener('pointerleave', () => { hovered = undefined; });
canvas.addEventListener('pointerup', event => {
  if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6 || sailing) return;
  const island = hit(event);
  if (island) selectIsland(island);
});
controls.addEventListener('start', stopTour);

function stopTour() {
  tour = undefined;
  $('tour').setAttribute('aria-pressed', 'false');
}
function nextTour(now) {
  if (!tour || now < tour.next) return;
  if (!state.islands.length) { stopTour(); return; }
  visit(state.islands[tour.index % state.islands.length].id);
  tour.index++;
  tour.next = now + 4300;
}
$('tour').addEventListener('click', () => {
  if (tour) { stopTour(); return; }
  if (sailing) stopSailing();
  tour = { index: 0, next: 0 };
  $('tour').setAttribute('aria-pressed', 'true');
});

function startSailing() {
  stopTour();
  closeInfo();
  travel = null;
  controls.enabled = false;
  world.player.visible = true;
  const home = state.islands[0];
  world.player.position.set(home?.x ?? 0, 0, home ? home.z + home.radius + 4 : 6);
  world.player.rotation.y = Math.PI;
  sailing = { speed: 0, near: null };
  $('sail').setAttribute('aria-pressed', 'true');
  $('helm').hidden = false;
  $('help').textContent = 'WASD／方向鍵駕船 · Esc 離開';
  canvas.focus({ preventScroll: true });
}
function stopSailing() {
  sailing = undefined;
  keys.clear();
  world.player.visible = false;
  world.wake.visible = false;
  controls.enabled = true;
  $('sail').setAttribute('aria-pressed', 'false');
  $('helm').hidden = true;
  $('help').textContent = '拖曳旋轉 · 滾輪縮放 · 點選島嶼';
}
$('sail').addEventListener('click', () => {
  if (sailing) { stopSailing(); overview(); }
  else startSailing();
});
for (const button of document.querySelectorAll('[data-steer]')) {
  const key = button.dataset.steer;
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    keys.add(key);
  });
  button.addEventListener('lostpointercapture', () => keys.delete(key));
}

function steer(time, dt) {
  const player = world.player;
  const forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
  const turn = Number(keys.has('a') || keys.has('arrowleft')) - Number(keys.has('d') || keys.has('arrowright'));
  sailing.speed = T.MathUtils.damp(sailing.speed, forward * 5.3, 3.6, dt);
  player.rotation.y += turn * dt * 1.65;
  const direction = new T.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  const prospect = player.position.clone().addScaledVector(direction, sailing.speed * dt);
  const blocked = state.islands.some(island => Math.hypot(island.x - prospect.x, island.z - prospect.z) < island.radius * .97);
  if (!blocked) player.position.copy(prospect);
  else sailing.speed = 0;
  player.position.y = world.waterAt(player.position.x, player.position.z, time) + .07;
  player.rotation.x = Math.cos(time * 2) * .055;
  player.rotation.z = .09 * turn + Math.sin(time * 2.3) * .06;
  const target = player.position.clone().addScaledVector(direction, 2.5).add(new T.Vector3(0, 1.25, 0));
  const chase = player.position.clone().addScaledVector(direction, -4.5).add(new T.Vector3(0, 2.5, 0));
  camera.position.lerp(chase, 1 - Math.exp(-dt * 5));
  controls.target.copy(target);
  camera.lookAt(target);
  let nearest;
  let nearestDistance = Infinity;
  for (const island of state.islands) {
    const distance = Math.hypot(island.x - player.position.x, island.z - player.position.z) - island.radius;
    if (distance < 2.0 && distance < nearestDistance) { nearest = island; nearestDistance = distance; }
  }
  if (nearest?.id !== sailing.near) {
    sailing.near = nearest?.id;
    if (nearest) { showInfo(nearest.id); audio.chime(); }
    else closeInfo();
  }
  world.updateWake(time, sailing.speed);
}

const viewDirection = new T.Vector3();
function overlayPositions() {
  const height = Math.max(1, $('viewport').clientHeight);
  const scale = 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * 32 / height;
  for (const [id, { island, group }] of world.islands) {
    const label = markers.get(id);
    if (!label) continue;
    label.sprite.position.set(island.x, label.height + group.position.y, island.z);
    label.sprite.scale.set(scale * label.ratio, scale, 1);
  }
  camera.getWorldDirection(viewDirection);
  const angle = Math.atan2(viewDirection.x, -viewDirection.z);
  $('bearing').style.transform = 'translate(-50%, -100%) rotate(' + angle + 'rad)';
}

class SceneAudio {
  makeLayer(kind, cutoff) {
    const { context } = this;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let slow = 0;
    let fast = 0;
    let drop = 0;
    const shape = {
      sea: () => slow * 3.2 + fast * .17,
      rain: noise => (noise - slow) * (.22 + drop * .49),
      snow: (noise, phase) => fast * (.30 + .16 * Math.sin(phase * Math.PI)) + slow * .65,
      fog: (noise, phase) => slow * 1.9 + Math.sin(phase * Math.PI * 56) * .065,
    }[kind];
    for (let i = 0; i < samples.length; i++) {
      const noise = Math.random() * 2 - 1;
      slow = .986 * slow + .014 * noise;
      fast = .64 * fast + .36 * noise;
      if (Math.random() < .0009) drop = .6 + Math.random() * .4;
      drop *= .997;
      const sample = shape(noise, i / context.sampleRate);
      samples[i] = sample * Math.min(1, i / 360, (samples.length - i - 1) / 360);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.mixer);
    source.start();
    return gain;
  }

  async toggle() {
    if (this.context?.state === 'running') {
      await this.context.suspend();
      return false;
    }
    if (!this.context) {
      this.context = new AudioContext();
      this.mixer = this.context.createGain();
      this.mixer.gain.value = .5;
      this.mixer.connect(this.context.destination);
      this.layers = {
        sea: this.makeLayer('sea', 650),
        rain: this.makeLayer('rain', 5700),
        snow: this.makeLayer('snow', 1330),
        fog: this.makeLayer('fog', 390),
      };
    }
    await this.context.resume();
    return true;
  }
  update(time) {
    if (this.context?.state !== 'running') return;
    const { weather } = state.world;
    const now = this.context.currentTime;
    const levels = {
      sea: (weather === 'clear' ? .24 : .15) + .05 * Math.sin(time * 1.15),
      rain: weather === 'rain' ? .40 : 0,
      snow: weather === 'snow' ? .23 : 0,
      fog: weather === 'fog' ? .23 : 0,
    };
    for (const [kind, gain] of Object.entries(this.layers)) gain.gain.setTargetAtTime(levels[kind], now, .19);
  }
  chime() {
    if (this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    for (const [index, pitch] of [440, 660, 880].entries()) {
      const start = now + index * .055;
      const wave = this.context.createOscillator();
      const volume = this.context.createGain();
      wave.frequency.value = pitch;
      volume.gain.setValueAtTime(.001, start);
      volume.gain.exponentialRampToValueAtTime(.13, start + .02);
      volume.gain.exponentialRampToValueAtTime(.001, start + .38);
      wave.connect(volume).connect(this.mixer);
      wave.start(start);
      wave.stop(start + .40);
    }
  }
}
const audio = new SceneAudio();
$('sound').addEventListener('click', async () => {
  try { $('sound').setAttribute('aria-pressed', String(await audio.toggle())); }
  catch (error) { console.error(error); toast('此瀏覽器無法啟用音效'); }
});

const types = [['temple', '神殿'], ['tower', '燈塔'], ['house', '小屋'], ['none', '無建築']];
const decorations = [['tree', '樹木'], ['flower', '花朵'], ['rock', '岩石']];
const routeTypes = [['bridge', '橋樑'], ['boat', '小船航線'], ['air', '飛船航線']];
const fields = $('fields');

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function field(parent, label, kind, value, action, config = {}) {
  const outer = element('label', label);
  const input = element(kind === 'select' || kind === 'textarea' ? kind : 'input');
  if (input.tagName === 'INPUT') input.type = kind;
  if (kind === 'textarea') input.rows = 2;
  if (kind === 'select') {
    for (const [id, title] of config.options) {
      const option = element('option', title);
      option.value = id;
      input.append(option);
    }
  }
  for (const name of ['min', 'max', 'step', 'placeholder', 'maxLength']) {
    if (config[name] !== undefined) input[name] = config[name];
  }
  if (kind === 'checkbox') { outer.className = 'check'; input.checked = Boolean(value); }
  else input.value = value ?? '';
  const read = () => {
    if (kind === 'checkbox') return input.checked;
    if (kind === 'number' || kind === 'range') {
      return Number.isFinite(input.valueAsNumber) ? clamp(input.valueAsNumber, config.min ?? -Infinity, config.max ?? Infinity) : value;
    }
    return input.value;
  };
  if (config.live) {
    let snapshot;
    input.addEventListener('input', () => {
      snapshot ??= JSON.stringify(state);
      config.live(read());
    });
    input.addEventListener('change', () => {
      action(read(), snapshot);
      snapshot = undefined;
    });
  } else {
    input.addEventListener('input', () => { input.dataset.pending = 'true'; });
    input.addEventListener('change', () => {
      delete input.dataset.pending;
      if (kind === 'number') input.value = read();
      action(read());
    });
  }
  outer.append(input);
  parent.append(outer);
  return input;
}

function pane(...classes) {
  const group = element('div', '', classes.join(' '));
  fields.append(group);
  return group;
}

function button(parent, label, action, style, disabled = false) {
  const node = element('button', label, style);
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', action);
  parent.append(node);
  return node;
}

function number(parent, label, value, callback, min, max, step = .1) {
  return field(parent, label, 'number', value, callback, { min, max, step });
}

function snapped(x, z) {
  const scale = 3.6;
  const r = 2 * z / (3 * scale);
  const q = x / (Math.sqrt(3) * scale) - r / 2;
  let a = Math.round(q);
  let b = Math.round(r);
  const c = Math.round(-q - r);
  if (Math.abs(q - a) > Math.abs(r - b) && Math.abs(q - a) > Math.abs(-q - r - c)) a = -b - c;
  else if (Math.abs(r - b) > Math.abs(-q - r - c)) b = -a - c;
  return [Number((Math.sqrt(3) * scale * (a + b / 2)).toFixed(2)), Number((1.5 * scale * b).toFixed(2))];
}

function keepOnIsland(item, radius) {
  const limit = Math.max(.18, radius * .866 - .26);
  const distance = Math.hypot(item.x, item.z);
  if (distance <= limit) return;
  item.x = Number((item.x * limit / distance).toFixed(2));
  item.z = Number((item.z * limit / distance).toFixed(2));
}

function renderIslands() {
  fields.append(element('h3', '島嶼設定'));
  const list = state.islands.map(item => [item.id, item.title || '未命名島嶼']);
  const island = state.islands.find(item => item.id === selected);
  const stack = pane('stack');
  if (list.length) {
    field(stack, '目前島嶼', 'select', selected, id => {
      selected = id; selectedDecor = undefined; renderPanel(); visit(id);
    }, { options: list });
  }
  const tools = pane('row');
  tools.style.marginTop = '8px';
  button(tools, '新增島嶼', () => commit(() => {
    let x = 5;
    let z = 7;
    while (state.islands.some(item => Math.hypot(item.x - x, item.z - z) < item.radius + 3.5)) {
      x -= 6.4;
      if (x < -26) { x = 5; z += 6.4; }
    }
    if (state.world.snap) [x, z] = snapped(x, z);
    selected = newId();
    state.islands.push({
      id: selected, title: '新島嶼', desc: '', url: '', x, z, radius: 2.8, color: '#7d9b6d', hero: false,
      building: { x: 0, z: 0, size: .85, color: '#d3b590', angle: 0, type: lesson >= 2 ? 'house' : 'none' }, decor: [],
    });
  }, { panel: true }));
  button(tools, '刪除島嶼', () => commit(() => {
    state.islands = state.islands.filter(item => item.id !== selected);
    state.routes = state.routes.filter(route => route.from !== selected && route.to !== selected);
    selected = state.islands[0]?.id;
  }, { panel: true }), 'danger', !island);
  if (!island) return;
  const change = (property, value, panel = false) => commit(() => { island[property] = value; }, { panel });
  field(stack, '網頁標題', 'text', island.title, value => change('title', value, true), { maxLength: 48 });
  field(stack, '簡介', 'textarea', island.desc, value => change('desc', value), { maxLength: 360 });
  field(stack, '網頁連結', 'text', island.url, value => change('url', value), { placeholder: 'https://…', maxLength: 400 });
  const position = pane('grid');
  const move = (axis, value) => {
    commit(() => {
      island[axis] = value;
      if (state.world.snap) [island.x, island.z] = snapped(island.x, island.z);
    }, { panel: state.world.snap });
  };
  number(position, 'X 位置', island.x, value => move('x', value), -48, 48);
  number(position, 'Z 位置', island.z, value => move('z', value), -48, 48);
  number(position, '島嶼半徑', island.radius, value => commit(() => {
    island.radius = Math.max(island.hero ? 2.4 : 1.2, value);
    keepOnIsland(island.building, island.radius);
    for (const item of island.decor) fitDecoration(item, island.radius);
  }, { panel: true }), island.hero ? 2.4 : 1.2, 10);
  field(position, '地表顏色', 'color', island.color, value => change('color', value));
  field(fields, '放置艾奧里亞', 'checkbox', island.hero, value => commit(() => {
    state.islands.forEach(item => { if (item === island || value) item.hero = item === island && value; });
    if (value) island.radius = Math.max(island.radius, 2.4);
  }, { panel: true }));

  if (lesson < 2) return;
  fields.append(element('h3', '特色建築'));
  const { building } = island;
  const modify = (object, key, value, constrain = false) => {
    commit(() => {
      object[key] = value;
      if (object !== building) fitDecoration(object, island.radius);
      else if (constrain) keepOnIsland(object, island.radius);
    }, { panel: object !== building || constrain || key === 'type' });
  };
  const buildingGrid = pane('grid');
  field(buildingGrid, '形狀', 'select', building.type, value => modify(building, 'type', value), { options: types });
  field(buildingGrid, '顏色', 'color', building.color, value => modify(building, 'color', value));
  number(buildingGrid, '大小', building.size, value => modify(building, 'size', value), .2, 3);
  number(buildingGrid, '方向（度）', building.angle, value => modify(building, 'angle', value), -360, 360, 1);
  number(buildingGrid, '島內 X', building.x, value => modify(building, 'x', value, true), -10, 10);
  number(buildingGrid, '島內 Z', building.z, value => modify(building, 'z', value, true), -10, 10);

  if (lesson < 3) return;
  fields.append(element('h3', '自然景物'));
  const setup = pane('row');
  for (const [type, label] of decorations) {
    button(setup, '+' + label, () => commit(() => {
      selectedDecor = newId();
      const angle = island.decor.length * 2.4;
      const radius = Math.min(island.radius * .63, island.radius * .866 - .26);
      const item = { id: selectedDecor, type, x: Number((Math.sin(angle) * radius).toFixed(2)), z: Number((Math.cos(angle) * radius).toFixed(2)), size: 1 };
      fitDecoration(item, island.radius);
      island.decor.push(item);
    }, { panel: true }));
  }
  const decor = island.decor.find(item => item.id === selectedDecor) ?? island.decor[0];
  if (!decor) return;
  const decorGrid = pane('grid');
  const decorOptions = island.decor.map((item, index) => [item.id, decorations.find(([key]) => key === item.type)[1] + ' ' + (index + 1)]);
  field(decorGrid, '選取景物', 'select', decor.id, id => { selectedDecor = id; renderPanel(); }, { options: decorOptions });
  number(decorGrid, '大小', decor.size, value => modify(decor, 'size', value), .2, 3);
  number(decorGrid, '島內 X', decor.x, value => modify(decor, 'x', value, true), -10, 10);
  number(decorGrid, '島內 Z', decor.z, value => modify(decor, 'z', value, true), -10, 10);
  button(fields, '刪除景物', () => commit(() => {
    island.decor = island.decor.filter(item => item !== decor);
  }, { panel: true }), 'danger');
}

function renderWorld() {
  fields.append(element('h3', '時間、天氣與風格'));
  const grid = pane('grid');
  const change = (key, value, scenery = false) => commit(() => {
    state.world[key] = value;
    if (!scenery) world.updateLighting();
  }, { scenery });
  field(grid, '時間', 'select', state.world.time, value => change('time', value), { options: [['dawn', '清晨'], ['day', '中午'], ['night', '晚上']] });
  field(grid, '天氣', 'select', state.world.weather, value => change('weather', value), { options: [['clear', '晴天'], ['rain', '下雨'], ['fog', '起霧'], ['snow', '下雪']] });
  if (lesson >= 7) field(fields, '世界風格', 'select', state.world.style, value => change('style', value, true), {
    options: [['low', '低多邊形'], ['neon', '賽博龐克'], ['pastel', '粉彩童話']],
  });
  fields.append(element('h3', '海浪'));
  const waves = pane('stack');
  for (const [key, label, min, max] of [['waveHeight', '海浪高度', 0, .24], ['waveSpeed', '海浪速度', 0, 3]]) {
    field(waves, label, 'range', state.world[key], (value, previous) =>
      commit(() => { state.world[key] = value; }, { scenery: false, previous }),
      { min, max, step: .01, live: value => { state.world[key] = value; } });
  }
  if (lesson >= 11) field(waves, '六角網格自動對齊', 'checkbox', state.world.snap, value => change('snap', value));
}

function renderRoutes() {
  fields.append(element('h3', '海面漂浮物'));
  const add = pane('row');
  for (const [type, label] of [['buoy', '浮標'], ['reef', '礁石']]) {
    button(add, '+' + label, () => commit(() => {
      selectedFloat = newId();
      state.floats.push({ id: selectedFloat, type, x: 0, z: 6.5 + state.floats.length * .4 });
    }, { panel: true }));
  }
  const floating = state.floats.find(item => item.id === selectedFloat) ?? state.floats[0];
  if (floating) {
    const grid = pane('grid');
    const choices = state.floats.map((item, i) => [item.id, (item.type === 'buoy' ? '浮標' : '礁石') + ' ' + (i + 1)]);
    field(grid, '目前物件', 'select', floating.id, id => { selectedFloat = id; renderPanel(); }, { options: choices });
    number(grid, 'X 位置', floating.x, value => commit(() => { floating.x = value; }), -55, 55);
    number(grid, 'Z 位置', floating.z, value => commit(() => { floating.z = value; }), -55, 55);
    button(grid, '刪除物件', () => commit(() => {
      state.floats = state.floats.filter(item => item !== floating);
    }, { panel: true }), 'danger');
  }
  fields.append(element('h3', '島嶼連線'));
  const islandOptions = state.islands.map(item => [item.id, item.title || '未命名島嶼']);
  const route = state.routes.find(item => item.id === selectedRoute) ?? state.routes[0];
  button(fields, '新增航道', () => commit(() => {
    selectedRoute = newId();
    state.routes.push({ id: selectedRoute, from: state.islands[0].id, to: state.islands[1].id, type: 'bridge' });
  }, { panel: true }), '', islandOptions.length < 2);
  if (!route) return;
  const grid = pane('grid');
  const options = state.routes.map((item, i) => [item.id, '連線 ' + (i + 1)]);
  field(grid, '目前連線', 'select', route.id, id => { selectedRoute = id; renderPanel(); }, { options });
  field(grid, '通行方式', 'select', route.type, value => commit(() => { route.type = value; }, { panel: true }), { options: routeTypes });
  for (const [key, other, label] of [['from', 'to', '起點'], ['to', 'from', '終點']]) {
    field(grid, label, 'select', route[key], value => commit(() => { route[key] = value; }, { panel: true }),
      { options: islandOptions.filter(([id]) => id !== route[other]) });
  }
  const issue = world.routeIssues.get(route.id);
  if (issue) fields.append(element('p', issue, 'danger route-issue'));
  button(fields, '刪除連線', () => commit(() => {
    state.routes = state.routes.filter(item => item !== route);
  }, { panel: true }), 'danger');
}

function renderPanel() {
  const scroll = fields.scrollTop;
  fields.replaceChildren();
  document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
  if (tab === 'islands') renderIslands();
  else if (tab === 'world') renderWorld();
  else renderRoutes();
  fields.scrollTop = scroll;
}

document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
  tab = button.dataset.tab;
  fields.scrollTop = 0;
  renderPanel();
}));

function updateMode() {
  hovered = undefined;
  $('editor').hidden = !editing;
  $('mode').setAttribute('aria-expanded', String(editing));
  $('mode-label').textContent = editing ? '返回訪客' : '開啟編輯器';
  if (editing) {
    stopTour();
    if (sailing) { stopSailing(); overview(); }
    else holdEditorCamera();
    renderPanel();
    updateButtons();
  }
  $('tour').hidden = editing || lesson < 9;
  $('sail').hidden = editing || lesson < 10;
  scheduleEditorViewport();
}

function setEditorExpanded(open) {
  editorExpanded = open;
  $('editor').dataset.expanded = String(open);
  $('editor-size').setAttribute('aria-expanded', String(open));
  $('editor-size').textContent = open ? '收合' : '展開';
}

function toggleEditor(open) {
  editing = open;
  if (!open) setEditorExpanded(false);
  updateMode();
  $(editing ? 'close-editor' : 'mode').focus({ preventScroll: true });
}

function scheduleEditorViewport() {
  if (!editorViewportFrame) editorViewportFrame = requestAnimationFrame(syncEditorViewport);
}

function syncEditorViewport() {
  editorViewportFrame = 0;
  const viewport = window.visualViewport;
  const field = document.activeElement;
  const fields = $('fields');
  const editingField = editing && innerWidth <= 930 && fields.contains(field)
    && field.matches('input[type=number],input[type=text],textarea');
  if (!editingField || Math.abs(editorViewportReference.width - innerWidth) > 32) {
    editorViewportReference = { width: innerWidth, height: innerHeight };
  }
  const height = Math.min(innerHeight, viewport?.height ?? innerHeight);
  const keyboard = editingField && Math.abs((viewport?.scale ?? 1) - 1) < .05
    && Math.max(innerHeight, editorViewportReference.height) - height > 100;
  document.body.classList.toggle('editor-keyboard', keyboard);
  if (!keyboard) {
    document.body.style.removeProperty('--editor-viewport-height');
    document.body.style.removeProperty('--editor-viewport-offset');
    return;
  }
  document.body.style.setProperty('--editor-viewport-height', Math.floor(height) + 'px');
  document.body.style.setProperty('--editor-viewport-offset', Math.round(viewport?.offsetTop ?? 0) + 'px');
  const fieldRect = field.getBoundingClientRect();
  const scrollRect = fields.getBoundingClientRect();
  if (fieldRect.bottom > scrollRect.bottom - 8) fields.scrollTop += fieldRect.bottom - scrollRect.bottom + 8;
  else if (fieldRect.top < scrollRect.top + 8) fields.scrollTop -= scrollRect.top - fieldRect.top + 8;
}

$('mode').addEventListener('click', () => toggleEditor(!editing));
$('close-editor').addEventListener('click', () => toggleEditor(false));
$('editor-size').addEventListener('click', () => setEditorExpanded(!editorExpanded));
$('editor').addEventListener('pointerdown', holdEditorCamera);
$('editor').addEventListener('focusin', holdEditorCamera);
$('editor').addEventListener('focusin', scheduleEditorViewport);
$('editor').addEventListener('focusout', scheduleEditorViewport);
window.addEventListener('resize', scheduleEditorViewport);
window.visualViewport?.addEventListener('resize', scheduleEditorViewport);
window.visualViewport?.addEventListener('scroll', scheduleEditorViewport);
$('close-info').addEventListener('click', closeInfo);
$('overview').addEventListener('click', () => { stopTour(); if (sailing) stopSailing(); overview(); });
$('undo').addEventListener('click', () => history(true));
$('redo').addEventListener('click', () => history(false));
$('save').addEventListener('click', () => {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); toast('已存到這台瀏覽器'); }
  catch (error) { console.warn(error); toast('此瀏覽器無法儲存，請改用匯出 HTML'); }
});

function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(blob);
  });
}

async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('無法讀取 ' + url);
  return response;
}

$('export').addEventListener('click', async () => {
  $('export').disabled = true;
  try {
    const snapshot = structuredClone(state);
    for (const item of snapshot.islands) item.url = safeUrl(item.url) ?? '';
    const [bundle, model] = await Promise.all([
      bundleSource?.trim() || fetchAsset(new URL('./island.bundle.js', document.baseURI)).then(response => response.text()),
      exported?.model || fetchAsset(assetUrl).then(response => response.blob()).then(readDataUrl),
    ]);
    const file = new DOMParser().parseFromString(originalHtml, 'text/html');
    file.querySelector('#island-seed').textContent = JSON.stringify({ state: snapshot, model, lesson, draftId: newId() }).replaceAll('<', '\\u003c');
    const script = file.querySelector('#island-app');
    script.removeAttribute('src');
    script.removeAttribute('defer');
    script.textContent = bundle.replace(/<\/script/gi, '<\\/script');
    file.body.append(script);
    const href = URL.createObjectURL(new Blob(['<!doctype html>\n', file.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }));
    const download = document.createElement('a');
    download.href = href;
    download.download = '學號_3D動態島.html';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    toast('已匯出獨立 HTML');
  } catch (error) {
    console.error(error);
    toast('匯出失敗，請重新整理再試一次');
  } finally {
    $('export').disabled = false;
  }
});

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (key === 'escape') {
    if (editing && lesson >= 6) { toggleEditor(false); return; }
    if (sailing) { stopSailing(); overview(); }
    else { stopTour(); closeInfo(); }
  }
  if (editing && lesson >= 11 && (event.ctrlKey || event.metaKey) && ['y', 'z'].includes(key)) {
    if (event.target.dataset?.pending) return;
    event.preventDefault();
    history(key === 'z' && !event.shiftKey);
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
  if (sailing && ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(key)) {
    event.preventDefault();
    keys.add(key);
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function resize() {
  const { clientWidth: width, clientHeight: height } = $('viewport');
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  world.renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe($('viewport'));
resize();
rebuild();
overview(true);
document.querySelector('[data-tab=world]').hidden = lesson < 4;
document.querySelector('[data-tab=routes]').hidden = lesson < 5;
$('mode').hidden = lesson < 6;
$('close-editor').hidden = lesson < 6;
$('sound').hidden = lesson < 7;
$('radar').hidden = lesson < 9;
$('undo').hidden = $('redo').hidden = lesson < 11;
$('save').hidden = lesson < 2;
$('export').hidden = lesson < 12;
if (exported?.editor) document.title += '｜第 ' + lesson + ' 關';
updateMode();
updateButtons();

Promise.resolve().then(async () => {
  const modelUrl = exported?.model
    ? URL.createObjectURL(await (await fetch(exported.model)).blob())
    : assetUrl;
  try {
    const feet = await world.loadHero(modelUrl);
    canvas.dataset.hero = 'ready';
    canvas.dataset.footHeight = feet.toFixed(4);
    canvas.dataset.platformHeight = PLINTH.toFixed(4);
    $('status').hidden = true;
  } finally {
    if (exported?.model) URL.revokeObjectURL(modelUrl);
  }
}).catch(error => {
  console.error(error);
  $('status').textContent = '島嶼已載入，角色模型載入失敗。';
});

let previousFrame = performance.now();
world.renderer.setAnimationLoop(now => {
  const dt = Math.min(.06, (now - previousFrame) / 1000);
  previousFrame = now;
  const time = now / 1000;
  nextTour(now);
  updateTravel(now);
  if (sailing) steer(time, dt);
  else if (!travel) controls.update(dt);
  world.tick(time, dt, camera, hovered);
  audio.update(time);
  overlayPositions();
  world.renderer.render(world.scene, camera);
});
